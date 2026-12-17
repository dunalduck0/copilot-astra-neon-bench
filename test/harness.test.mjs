import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { UsageMeter } from "../src/usage.mjs";
import { makePermissionHandler, toolConfig } from "../src/permissions.mjs";
import { resolveEffort, resolveModels } from "../src/models.mjs";

const catalogEntry = (id, efforts, extra = {}) => ({
  id,
  name: id,
  capabilities: { supports: { vision: true, reasoningEffort: true }, limits: { max_context_window_tokens: 1_000_000, vision: { supported_media_types: ["image/png"], max_prompt_images: 1 } } },
  policy: { state: "enabled" },
  supportedReasoningEfforts: efforts,
  billing: { tokenPrices: { inputPrice: 800, outputPrice: 4000, cacheReadPrice: 40, cacheWritePrice: 1000, contextMax: 272000, longContext: { inputPrice: 1600, outputPrice: 6000, cacheReadPrice: 80, cacheWritePrice: 2000 } } },
  ...extra,
});

test("missing token fields stay null instead of becoming zero", () => {
  const m = new UsageMeter();
  m.add({ model: "x", inputTokens: 100, outputTokens: 10 });
  m.add({ model: "x", inputTokens: 50, outputTokens: 5 });
  const t = m.tokens();
  assert.equal(t.inputTokens, 150);
  assert.equal(t.reasoningTokens, null);
  assert.equal(t.reasoningTokensReportedCalls, 0);
  assert.equal(m.creditsStatus(), "unavailable");
});

test("reported zero is kept as zero", () => {
  const m = new UsageMeter();
  m.add({ model: "x", inputTokens: 1, outputTokens: 1, reasoningTokens: 0, copilotUsage: { totalNanoAiu: 0 } });
  assert.equal(m.tokens().reasoningTokens, 0);
  assert.equal(m.creditsStatus(), "complete");
  assert.equal(m.aiCredits, 0);
});

test("credits status is partial when only some calls report credits", () => {
  const m = new UsageMeter();
  m.add({ model: "x", copilotUsage: { totalNanoAiu: 2e9 } });
  m.add({ model: "x" });
  assert.equal(m.creditsStatus(), "partial");
  assert.equal(m.aiCredits, 2);
});

test("verify flags wrong model, effort, auto and BYOK", () => {
  const m = new UsageMeter();
  m.add({ model: "a", reasoningEffort: "medium", isAuto: false, isByok: false, provider: { kind: "copilot" } });
  assert.equal(m.verify("a", "medium").valid, true);
  m.add({ model: "b", reasoningEffort: "high", isAuto: true, isByok: true });
  const v = m.verify("a", "medium");
  assert.equal(v.valid, false);
  assert.equal(v.problems.length, 4);
});

test("API-equivalent estimate applies cache prices and the long-context tier per call", () => {
  const prices = { a: resolveModels([catalogEntry("a", ["medium"])], ["a"])[0].pricesUsdPer1M };
  const m = new UsageMeter();
  // 100k input of which 60k cache read and 10k cache write; 1k output: short tier
  m.add({ model: "a", inputTokens: 100_000, cacheReadTokens: 60_000, cacheWriteTokens: 10_000, outputTokens: 1_000 });
  const short = (30_000 * 8 + 60_000 * 0.4 + 10_000 * 10 + 1_000 * 40) / 1e6;
  assert.equal(m.apiEquivalentUsd(prices).usd, Math.round(short * 1e4) / 1e4);
  // 300k uncached input -> long tier for the whole call
  const m2 = new UsageMeter();
  m2.add({ model: "a", inputTokens: 300_000, outputTokens: 0 });
  assert.equal(m2.apiEquivalentUsd(prices).usd, Math.round(300_000 * 16 / 1e6 * 1e4) / 1e4);
});

test("router IDs and unknown models are rejected; unsupported effort never falls back", () => {
  const catalog = [catalogEntry("gpt-6.3-astra", ["low", "medium", "high"]), catalogEntry("gemini-4-neon", ["low", "medium", "high"])];
  assert.throws(() => resolveModels(catalog, ["auto"]), /router/);
  assert.throws(() => resolveModels(catalog, ["gpt-9"]), /not in this account/);
  const [astra] = resolveModels(catalog, ["gpt-6.3-astra"]);
  assert.equal(resolveEffort(astra, "high"), "high");
  assert.throws(() => resolveEffort(astra, "xhigh"), /refusing to fall back/);
});

test("disabled policy is rejected", () => {
  assert.throws(() => resolveModels([catalogEntry("m", ["low"], { policy: { state: "disabled" } })], ["m"]), /policy/);
});

test("permission policy confines file access and shell to the workspace", () => {
  const ws = path.join(os.tmpdir(), "cab-test-ws");
  const repo = path.join(os.tmpdir(), "cab-test-repo");
  const { handler } = makePermissionHandler({ workspace: ws, forbiddenRoots: [repo] });
  assert.equal(handler({ kind: "read", path: path.join(ws, "a.mjs") }).kind, "approve-once");
  assert.equal(handler({ kind: "read", path: path.join(repo, "tasks", "x", "grader", "grade.mjs") }).kind, "reject");
  assert.equal(handler({ kind: "write", fileName: path.join(ws, "..", "escape.txt") }).kind, "reject");
  assert.equal(handler({ kind: "shell", fullCommandText: "node --test", resolvedWorkingDirectory: ws, possiblePaths: [], possibleUrls: [] }).kind, "approve-once");
  assert.equal(handler({ kind: "shell", fullCommandText: "npm install left-pad", resolvedWorkingDirectory: ws, possiblePaths: [], possibleUrls: [] }).kind, "reject");
  assert.equal(handler({ kind: "shell", fullCommandText: "x", resolvedWorkingDirectory: ws, possiblePaths: [], possibleUrls: [{ url: "https://example.com/" }] }).kind, "reject");
  assert.equal(handler({ kind: "shell", fullCommandText: "type secrets", resolvedWorkingDirectory: ws, possiblePaths: [path.join(os.homedir(), ".ssh", "id_rsa")], possibleUrls: [] }).kind, "reject");
  assert.equal(handler({ kind: "url", url: "https://example.com" }).kind, "reject");
  assert.equal(handler({ kind: "mcp", toolName: "x" }).kind, "reject");
  assert.equal(handler({ kind: "read", path: path.join(ws, "a"), managedApprovalRequired: true }).kind, "reject");
});

test("tool config always excludes web, skills and sub-agents", () => {
  for (const mode of ["full", "readonly", "none"]) {
    const c = toolConfig(mode);
    for (const t of ["web_fetch", "task", "skill"]) assert.ok(c.excludedTools.includes(t));
    assert.ok(!c.availableTools.includes("web_fetch"));
  }
  assert.deepEqual(toolConfig("none").availableTools, []);
});
