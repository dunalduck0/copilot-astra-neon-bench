// Explicit model discovery through the Copilot SDK. No "auto", no fallback,
// no BYOK provider: every requested ID must exist in the Copilot catalog and
// every requested effort must be advertised for that model.
import { CopilotClient } from "@github/copilot-sdk";

export const FORBIDDEN_IDS = new Set(["auto", "fusion"]);

export function describeModel(m) {
  const tp = m.billing?.tokenPrices;
  const usd = (cents) => (cents == null ? null : cents / 100);
  return {
    id: m.id,
    name: m.name,
    vendor: m.vendor ?? null,
    provider: m.provider ?? null,
    policy: m.policy?.state ?? null,
    supportedReasoningEfforts: m.supportedReasoningEfforts ?? [],
    defaultReasoningEffort: m.defaultReasoningEffort ?? null,
    capabilityReasoningEfforts: m.capabilities?.supports?.reasoning_effort ?? null,
    contextWindow: m.capabilities?.limits?.max_context_window_tokens ?? null,
    maxPromptTokens: m.capabilities?.limits?.max_prompt_tokens ?? null,
    maxOutputTokens: m.capabilities?.limits?.max_output_tokens ?? null,
    vision: m.capabilities?.supports?.vision ?? false,
    supportedMediaTypes: m.capabilities?.limits?.vision?.supported_media_types ?? [],
    maxPromptImages: m.capabilities?.limits?.vision?.max_prompt_images ?? null,
    nativeVideoInput: (m.capabilities?.limits?.vision?.supported_media_types ?? []).some((t) => t.startsWith("video/")),
    nativeAudioInput: (m.capabilities?.limits?.vision?.supported_media_types ?? []).some((t) => t.startsWith("audio/")),
    // Copilot catalog token prices are cents per 1M tokens; converted to USD per 1M.
    pricesUsdPer1M: tp
      ? {
          input: usd(tp.inputPrice),
          cachedInput: usd(tp.cacheReadPrice ?? tp.cachePrice),
          cacheWrite: usd(tp.cacheWritePrice),
          output: usd(tp.outputPrice),
          tierThresholdTokens: tp.contextMax ?? null,
          longContext: tp.longContext
            ? {
                input: usd(tp.longContext.inputPrice),
                cachedInput: usd(tp.longContext.cacheReadPrice ?? tp.longContext.cachePrice),
                cacheWrite: usd(tp.longContext.cacheWritePrice),
                output: usd(tp.longContext.outputPrice),
              }
            : null,
        }
      : null,
  };
}

/** Validate explicit IDs against the live catalog. Throws on anything ambiguous. */
export function resolveModels(catalog, ids) {
  const out = [];
  for (const id of ids) {
    if (FORBIDDEN_IDS.has(id)) throw new Error(`Model "${id}" is a router, not an explicit model ID; refusing.`);
    const m = catalog.find((x) => x.id === id);
    if (!m) throw new Error(`Model "${id}" is not in this account's Copilot catalog (available: ${catalog.map((x) => x.id).join(", ")})`);
    if (m.policy && m.policy.state !== "enabled") throw new Error(`Model "${id}" policy state is ${m.policy.state}; enable it in Copilot settings first.`);
    out.push(describeModel(m));
  }
  return out;
}

export function resolveEffort(model, requested) {
  if (!requested) throw new Error(`No effort configured for ${model.id}`);
  if (!model.supportedReasoningEfforts.includes(requested)) {
    throw new Error(`Effort "${requested}" is not advertised for ${model.id} (supported: ${model.supportedReasoningEfforts.join(", ") || "none"}); refusing to fall back.`);
  }
  return requested;
}

export async function listCatalog({ env, baseDirectory } = {}) {
  const client = new CopilotClient({ logLevel: "error", env, baseDirectory });
  await client.start();
  try {
    const auth = await client.getAuthStatus().catch((e) => ({ isAuthenticated: false, statusMessage: String(e) }));
    const catalog = auth.isAuthenticated ? await client.listModels() : [];
    let quota = null;
    try { quota = await client.rpc.account.getQuota({}); } catch { /* optional */ }
    return { auth, catalog, quota };
  } finally {
    await client.stop();
  }
}

export async function discoverModels({ ids, print = true }) {
  const { auth, catalog } = await listCatalog();
  if (!auth.isAuthenticated) throw new Error(`Copilot not authenticated: ${auth.statusMessage ?? "unknown"}`);
  const models = resolveModels(catalog, ids);
  if (print) {
    console.log(`Authenticated as ${auth.login ?? "?"} (${auth.authType})\n`);
    for (const m of models) {
      const p = m.pricesUsdPer1M;
      console.log(`${m.id}  (${m.name}, ${m.vendor ?? "?"})`);
      console.log(`  efforts (SDK supportedReasoningEfforts): ${m.supportedReasoningEfforts.join(", ")}  default: ${m.defaultReasoningEffort ?? "not reported"}`);
      if (m.capabilityReasoningEfforts && m.capabilityReasoningEfforts.join() !== m.supportedReasoningEfforts.join()) {
        console.log(`  note: capabilities.supports.reasoning_effort lists ${m.capabilityReasoningEfforts.join(", ")}; the harness only uses the SDK-advertised list`);
      }
      console.log(`  context ${m.contextWindow}  prompt ${m.maxPromptTokens}  output ${m.maxOutputTokens}`);
      console.log(`  media: ${m.supportedMediaTypes.join(", ") || "none"} (max images/prompt ${m.maxPromptImages}); native video: ${m.nativeVideoInput ? "yes" : "NO"}; native audio: ${m.nativeAudioInput ? "yes" : "NO"}`);
      if (p) console.log(`  catalog price USD/1M: in ${p.input} cached ${p.cachedInput} cache-write ${p.cacheWrite} out ${p.output}${p.longContext ? `; above ${p.tierThresholdTokens} tok: in ${p.longContext.input} out ${p.longContext.output}` : ""}`);
      console.log("");
    }
  }
  return { auth: { login: auth.login, authType: auth.authType }, models };
}
