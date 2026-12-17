// Markdown scoreboard from results.jsonl. Missing token metrics print as "n/r"
// (not reported) and are never treated as zero.
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "./tasks.mjs";
import { canonicalProfile } from "./runner.mjs";

const fmt = {
  s: (ms) => (ms == null ? "n/a" : `${(ms / 1000).toFixed(1)}s`),
  n: (v) => (v == null ? "n/r" : v.toLocaleString("en-US")),
  usd: (v) => (v == null ? "n/a" : `$${v.toFixed(v < 0.1 ? 3 : 2)}`),
  cr: (v, status) => (v == null || status === "unavailable" || status === "no-calls" ? "n/r" : `${v.toFixed(1)}${status === "partial" ? "*" : ""}`),
};

export async function latestRunDir() {
  const runs = path.join(REPO_ROOT, "runs");
  if (!existsSync(runs)) return null;
  const dirs = (await readdir(runs, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  return dirs.length ? path.join(runs, dirs.at(-1)) : null;
}

export async function loadResults(runDirs) {
  const recs = [];
  for (const d of runDirs) {
    const f = path.join(d, "results.jsonl");
    if (!existsSync(f)) continue;
    for (const line of (await readFile(f, "utf8")).split(/\r?\n/)) if (line.trim()) recs.push(JSON.parse(line));
  }
  return recs;
}

function scoreCell(r) {
  const g = r.grade ?? {};
  if (r.status === "blocked" || g.status === "blocked") return `blocked (${(g.notes ?? [r.blockedReason])[0]})`;
  if (r.status === "skipped-budget") return "skipped (budget)";
  if (g.status !== "graded") return `${g.status ?? r.status}`;
  const groups = Object.entries(g.groups ?? {}).map(([k, v]) => `${k} ${v.passed}/${v.total}`).join(", ");
  return `**${g.pass ? "PASS" : "FAIL"}** ${g.score}/${g.max}${groups ? ` (${groups})` : ""}${r.status !== "ok" ? ` [${r.status}]` : ""}`;
}

export async function report({ runDir } = {}) {
  const dir = runDir ? path.resolve(runDir) : await latestRunDir();
  if (!dir) return "No runs found.";
  const recs = await loadResults([dir]);
  const manifest = existsSync(path.join(dir, "run.json")) ? JSON.parse(await readFile(path.join(dir, "run.json"), "utf8")) : null;
  const out = [];
  out.push(`# Run ${manifest?.runId ?? path.basename(dir)}`);
  if (manifest) {
    out.push("");
    out.push(`Harness: GitHub Copilot SDK ${manifest.sdkVersion} · profile \`${canonicalProfile(manifest.profile)}\` · bench commit \`${manifest.benchRepo?.commit?.slice(0, 12) ?? "?"}\`${manifest.benchRepo?.dirty ? " (dirty)" : ""} · ${manifest.host.platform}/${manifest.host.arch}, ${manifest.host.cpuModel}`);
  }
  out.push("");
  out.push("| Task | Model | Effort | Result | Wall time | Input tok (cached) | Output tok (reasoning) | Copilot AI credits | API-equiv. est. | Tool calls | Valid |");
  out.push("|---|---|---|---|---|---|---|---|---|---|---|");
  for (const r of recs) {
    const t = r.tokens ?? {};
    out.push(
      `| ${r.task} | ${r.model} | ${r.effort} | ${scoreCell(r)} | ${fmt.s(r.wallMs)} | ${fmt.n(t.inputTokens)} (${fmt.n(t.cacheReadTokens)}) | ${fmt.n(t.outputTokens)} (${fmt.n(t.reasoningTokens)}) | ${fmt.cr(r.copilot?.aiCredits, r.copilot?.aiCreditsStatus)} | ${fmt.usd(r.apiEquivalent?.usd)} | ${r.toolCalls ?? "n/a"} | ${r.verify ? (r.verify.valid ? "yes" : `NO: ${r.verify.problems.join("; ")}`) : "n/a"} |`,
    );
  }
  out.push("");
  out.push("Legend: `n/r` = not reported by the service (not zero). Copilot AI credits = sum of `copilotUsage.totalNanoAiu / 1e9` over the session's model calls, as reported by Copilot (`*` = some calls lacked a figure). API-equiv. est. = tokens × the model's list price from the Copilot catalog; an estimate for comparison with public API pricing, not a bill. Valid = every model call was served by the requested model at the requested effort, without Auto routing or BYOK.");
  return out.join("\n");
}
