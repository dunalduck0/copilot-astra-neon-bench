// Paired benchmark orchestration.
import { appendFile, mkdir, readFile, writeFile, cp, rm } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { REPO_ROOT, buildTask, loadGrader, loadTasks, renderPrompt, sha256, treeHash } from "./tasks.mjs";
import { createWorkspace } from "./workspace.mjs";
import { detectToolchains, missingRequirements, toolchainEnv } from "./toolchains.mjs";
import { listCatalog, resolveEffort, resolveModels } from "./models.mjs";
import { runSession } from "./session.mjs";
import { blocked, freshDir, runCmd } from "./grading/helpers.mjs";

const SDK_VERSION = JSON.parse(readFileSync(path.join(REPO_ROOT, "node_modules", "@github", "copilot-sdk", "package.json"), "utf8")).version;

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
}

export const PROFILE_ALIASES = { "equal-medium": "medium", "equal-high": "high" };
export const canonicalProfile = (name) => PROFILE_ALIASES[name] ?? name;

function effortFor(task, model, profileCfg, forced) {
  if (forced) return { effort: forced, source: "cli --effort" };
  if (profileCfg.effort === "published") {
    const pub = task.published?.[model.id]?.effort;
    const first = pub ? String(pub).match(/\b(low|medium|high|xhigh|max)\b/)?.[1] : null;
    if (!first) return { effort: "medium", source: "published (not reported; medium)" };
    return { effort: first, source: `published (${pub})` };
  }
  return { effort: profileCfg.effort[model.id], source: "profile" };
}

/** Pair order alternates per task so neither model systematically runs first. */
function pairOrder(models, index, mode) {
  if (mode !== "alternate" || models.length !== 2) return models;
  return index % 2 === 0 ? models : [...models].reverse();
}

async function gitRevision() {
  const r = await runCmd("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, timeoutMs: 10_000 });
  const d = await runCmd("git", ["status", "--porcelain"], { cwd: REPO_ROOT, timeoutMs: 10_000 });
  return { commit: r.stdout.trim() || null, dirty: d.stdout.trim().length > 0 };
}

export async function preflight({ config, models: ids, tasks: filter }) {
  const env = await toolchainEnv(config.toolchains ?? {}, path.join(os.tmpdir(), "cab-shims"));
  const tc = await detectToolchains(env);
  const { auth, catalog, quota } = await listCatalog({ env });
  console.log(`auth: ${auth.isAuthenticated ? `${auth.login} via ${auth.authType}` : `NOT AUTHENTICATED (${auth.statusMessage})`}`);
  console.log(`sdk: @github/copilot-sdk ${SDK_VERSION}`);
  console.log(`toolchains: ${JSON.stringify(tc, null, 0)}`);
  if (auth.isAuthenticated) {
    const models = resolveModels(catalog, ids);
    for (const m of models) console.log(`model ${m.id}: efforts ${m.supportedReasoningEfforts.join("/")}, media ${m.supportedMediaTypes.join(",")}`);
    const pi = quota?.quotaSnapshots?.premium_interactions;
    if (pi) console.log(`premium quota: ${pi.isUnlimitedEntitlement ? "unlimited" : `${pi.remainingPercentage}% remaining`}, token-based billing: ${pi.tokenBasedBilling ?? "n/r"}, overage allowed: ${pi.usageAllowedWithExhaustedQuota}`);
  }
  for (const t of await loadTasks(filter)) {
    const missing = missingRequirements(t, tc);
    console.log(`${t.id.padEnd(28)} ${t.mode.padEnd(6)} ${missing.length ? `BLOCKED (${missing.join(", ")})` : "ready"}`);
  }
}

export async function run(opts) {
  const { config, models: ids, profile: requestedProfile, effort: forced, dryRun, yes, maxCreditsPerRun, maxCreditsTotal, repeat, keepWorkspaces } = opts;
  const profile = canonicalProfile(requestedProfile);
  const profileCfg = config.profiles?.[profile];
  if (!profileCfg) throw new Error(`Unknown profile ${profile} (have: ${Object.keys(config.profiles ?? {}).join(", ")})`);
  const tasks = await loadTasks(opts.tasks);
  const runId = stamp();
  const runDir = path.resolve(opts.out ?? path.join(REPO_ROOT, "runs", runId));
  const wsRoot = path.join(os.tmpdir(), "cab-ws", runId);
  const env = await toolchainEnv(config.toolchains ?? {}, path.join(wsRoot, "shims"));
  const tc = await detectToolchains(env);

  const { auth, catalog } = await listCatalog({ env });
  if (!auth.isAuthenticated) throw new Error(`Copilot not authenticated: ${auth.statusMessage}`);
  const models = resolveModels(catalog, ids);
  const prices = Object.fromEntries(models.map((m) => [m.id, m.pricesUsdPer1M]));

  // Build the plan (validates efforts before any model call).
  const plan = [];
  for (const [ti, task] of tasks.entries()) {
    await buildTask(task);
    const prompt = await renderPrompt(task);
    const missing = missingRequirements(task, tc);
    for (let r = 0; r < repeat; r++) {
      const pairId = `${task.id}#${r + 1}`;
      pairOrder(models, ti + r, config.order).forEach((m, orderInPair) => {
        const e = effortFor(task, m, profileCfg, forced);
        resolveEffort(m, e.effort);
        plan.push({ task, model: m, effort: e.effort, effortSource: e.source, prompt, pairId, orderInPair, missing });
      });
    }
  }

  console.log(`Plan: ${plan.length} sessions, profile ${profile}, harness Copilot SDK ${SDK_VERSION}`);
  for (const p of plan) {
    console.log(`  ${p.pairId.padEnd(30)} ${p.model.id.padEnd(15)} effort=${p.effort.padEnd(6)} ${p.missing.length ? `BLOCKED (${p.missing.join(", ")})` : ""}`);
  }
  if (dryRun) return { plan };
  if (!yes) throw new Error("Live model calls require --yes (use --dry-run to inspect the plan).");
  if (maxCreditsPerRun == null || maxCreditsTotal == null || !Number.isFinite(maxCreditsPerRun) || !Number.isFinite(maxCreditsTotal)) {
    throw new Error("Live runs require explicit --max-credits-per-run and --max-credits-total (AI credits as reported by Copilot).");
  }

  await mkdir(runDir, { recursive: true });
  const resultsFile = path.join(runDir, "results.jsonl");
  const manifest = {
    runId,
    startedAt: new Date().toISOString(),
    harness: "github-copilot-sdk",
    sdkVersion: SDK_VERSION,
    benchRepo: await gitRevision(),
    host: { platform: process.platform, arch: process.arch, node: process.version, cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model },
    toolchains: tc,
    profile,
    profileDescription: profileCfg.description,
    budget: { maxCreditsPerRun, maxCreditsTotal },
    models,
    tasks: [],
  };
  for (const task of tasks) {
    const prompt = await renderPrompt(task);
    manifest.tasks.push({ id: task.id, mode: task.mode, tools: task.tools, promptSha256: sha256(prompt), promptChars: prompt.length, starterSha256: await treeHash(path.join(task.dir, task.starter ?? "starter")) });
  }
  await writeFile(path.join(runDir, "run.json"), JSON.stringify(manifest, null, 2));

  let spent = 0;
  for (const p of plan) {
    const { task, model } = p;
    const slot = path.join(runDir, task.id, `${model.id}${repeat > 1 ? `__${p.pairId.split("#")[1]}` : ""}`);
    await mkdir(slot, { recursive: true });
    const ws = path.join(wsRoot, task.id, model.id + (repeat > 1 ? `-${p.pairId.split("#")[1]}` : ""), "ws");
    const base = {
      ts: new Date().toISOString(), runId, task: task.id, group: task.group, mode: task.mode, model: model.id, modelName: model.name,
      effort: p.effort, effortSource: p.effortSource, profile, harness: "github-copilot-sdk", sdkVersion: SDK_VERSION,
      pairId: p.pairId, orderInPair: p.orderInPair,
      promptSha256: sha256(p.prompt), starterSha256: await treeHash(path.join(task.dir, task.starter ?? "starter")),
      published: task.published?.[model.id] ?? null,
      capability: task.capability ?? null,
    };
    if (p.missing.length) {
      const rec = { ...base, status: "blocked", blockedReason: `missing toolchain: ${p.missing.join(", ")}`, grade: blocked(`missing toolchain: ${p.missing.join(", ")}`) };
      await appendFile(resultsFile, JSON.stringify(rec) + "\n");
      console.log(`[blocked] ${p.pairId} ${model.id}: ${rec.blockedReason}`);
      continue;
    }
    if (spent >= maxCreditsTotal) {
      const rec = { ...base, status: "skipped-budget", grade: blocked("total credit cap reached") };
      await appendFile(resultsFile, JSON.stringify(rec) + "\n");
      console.log(`[skip] ${p.pairId} ${model.id}: total cap reached (${spent.toFixed(1)} credits)`);
      continue;
    }

    await createWorkspace(task, ws);
    const perRunCap = Math.min(maxCreditsPerRun, maxCreditsTotal - spent);
    console.log(`[run] ${p.pairId} ${model.id} effort=${p.effort} cap=${perRunCap.toFixed(0)} credits ...`);
    const s = await runSession({
      model: model.id,
      effort: p.effort,
      prompt: p.prompt,
      workspace: ws,
      toolsMode: task.tools ?? "full",
      timeoutMs: (task.timeoutMinutes ?? 20) * 60_000,
      maxCredits: perRunCap,
      env,
      homeDir: path.join(wsRoot, "homes", `${task.id}-${model.id}`),
      transcriptFile: path.join(slot, "transcript.jsonl"),
      forbiddenRoots: [REPO_ROOT, runDir],
    });
    spent += s.meter.aiCredits;
    await writeFile(path.join(slot, "answer.md"), s.answer ?? "");

    const scratch = await freshDir(path.join(wsRoot, "scratch", task.id, model.id));
    let grade;
    try {
      const grader = await loadGrader(task);
      grade = await grader({ workspace: ws, answer: s.answer ?? "", taskDir: task.dir, scratchDir: scratch, env, toolchains: tc, log: () => {} });
    } catch (err) {
      grade = { status: "error", pass: false, score: 0, max: null, checks: [], notes: [String(err?.stack ?? err).slice(0, 2000)] };
    }
    await archiveArtifacts({ ws, scratch, slot, grade });

    const verify = s.meter.verify(model.id, p.effort);
    const rec = {
      ...base,
      status: s.status,
      error: s.error,
      runtimeVersion: s.runtimeVersion,
      wallMs: s.wallMs,
      toolCalls: s.toolCalls,
      toolCounts: s.toolCounts,
      permissionsRejected: s.permissionDecisions.filter((d) => d.decision !== "approve").length,
      tokens: s.meter.tokens(),
      copilot: {
        aiCredits: Math.round(s.meter.aiCredits * 1000) / 1000,
        aiCreditsStatus: s.meter.creditsStatus(),
        sessionMetrics: s.copilotMetrics,
      },
      apiEquivalent: s.meter.apiEquivalentUsd(prices),
      verify,
      grade: { status: grade.status, score: grade.score, max: grade.max, pass: grade.pass, groups: grade.groups, metrics: grade.metrics, notes: grade.notes },
    };
    await writeFile(path.join(slot, "grade.json"), JSON.stringify(grade, null, 2));
    await writeFile(path.join(slot, "calls.json"), JSON.stringify(s.meter.calls, null, 2));
    await appendFile(resultsFile, JSON.stringify(rec) + "\n");
    console.log(`      -> ${s.status} ${(s.wallMs / 1000).toFixed(1)}s grade ${grade.status} ${grade.score ?? "-"}/${grade.max ?? "-"} pass=${grade.pass} credits=${rec.copilot.aiCredits} valid=${verify.valid}${verify.valid ? "" : ` (${verify.problems.join("; ")})`}`);
    if (!keepWorkspaces) await rm(path.join(ws, ".."), { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
    await rm(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  }
  if (!keepWorkspaces) await rm(wsRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  console.log(`\nResults: ${resultsFile}\nTotal AI credits reported: ${spent.toFixed(2)}`);
  return { runDir, resultsFile };
}

/** Keep the candidate's diff and deliverables plus grader screenshots in the private run dir. */
async function archiveArtifacts({ ws, scratch, slot, grade }) {
  const root = await runCmd("git", ["rev-list", "--max-parents=0", "HEAD"], { cwd: ws, timeoutMs: 20_000 });
  const sha = root.stdout.trim().split(/\s+/)[0];
  if (sha) {
    await runCmd("git", ["add", "-A"], { cwd: ws, timeoutMs: 20_000 });
    const diff = await runCmd("git", ["diff", "--cached", sha, "--", "."], { cwd: ws, timeoutMs: 30_000 });
    await writeFile(path.join(slot, "diff.patch"), diff.stdout);
  }
  const shots = grade?.metrics?.screenshots;
  if (Array.isArray(shots) && shots.length) {
    await mkdir(path.join(slot, "screens"), { recursive: true });
    grade.metrics.screenshots = [];
    for (const s of shots) {
      if (!existsSync(s)) continue;
      const dst = path.join(slot, "screens", path.basename(s));
      await cp(s, dst);
      grade.metrics.screenshots.push(path.relative(slot, dst).split(path.sep).join("/"));
    }
  }
}

export async function regrade({ config, runDir, tasks: filter }) {
  if (!runDir) throw new Error("grade <runDir> required");
  const lines = (await readFile(path.join(runDir, "results.jsonl"), "utf8")).split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
  const env = await toolchainEnv(config.toolchains ?? {}, path.join(os.tmpdir(), "cab-shims"));
  const tc = await detectToolchains(env);
  const tasks = await loadTasks(filter);
  for (const rec of lines) {
    const task = tasks.find((t) => t.id === rec.task);
    if (!task || rec.mode !== "chat") continue; // agent workspaces are not retained by default
    const answer = await readFile(path.join(runDir, rec.task, rec.model, "answer.md"), "utf8").catch(() => "");
    const scratch = await freshDir(path.join(os.tmpdir(), "cab-regrade", rec.task, rec.model));
    const grader = await loadGrader(task);
    const g = await grader({ workspace: scratch, answer, taskDir: task.dir, scratchDir: scratch, env, toolchains: tc, log: () => {} });
    console.log(`${rec.task} ${rec.model}: ${g.status} ${g.score}/${g.max} pass=${g.pass}`);
  }
}
