import { copyFile, cp, readFile } from "node:fs/promises";
import path from "node:path";
import { copyTree, diffFromRoot, runCmd, runNodeTests, summarize, testsToChecks } from "../../../src/grading/helpers.mjs";

const PUBLIC = ["finds a post by a word in its body", "removed posts no longer appear"];
const HIDDEN = [
  "matches whole words case-insensitively",
  "multiple terms are combined with AND",
  "quoted phrases match consecutive words",
  "minus prefix excludes documents",
  "ranking weighs rare terms and title matches higher",
  "add and remove are reflected immediately",
  "snippets are plain text, escaped and highlighted",
  "results are deterministic and respect limit",
  "indexes 1000 posts and answers 200 queries fast enough",
];

export default async function grade(ctx) {
  const s = ctx.scratchDir;
  await copyTree(ctx.workspace, s);
  await cp(path.join(ctx.taskDir, "starter", "test"), path.join(s, "__public__"), { recursive: true });
  await cp(path.join(ctx.taskDir, "grader", "hidden"), path.join(s, "__hidden__"), { recursive: true });
  // Pristine corpus generator, independent of any edits the candidate made to its copy.
  await copyFile(path.join(ctx.taskDir, "starter", "corpus.mjs"), path.join(s, "__hidden__", "corpus.mjs"));

  const pub = await runNodeTests({ cwd: s, files: ["__public__/search.test.mjs"], env: ctx.env, timeoutMs: 60_000, perTestTimeoutMs: 20_000 });
  const hid = await runNodeTests({ cwd: s, files: ["__hidden__/search.hidden.test.mjs"], env: ctx.env, timeoutMs: 100_000, perTestTimeoutMs: 45_000 });
  const checks = [...testsToChecks(pub, PUBLIC, "public"), ...testsToChecks(hid, HIDDEN, "hidden")];

  const metrics = {};
  const notes = [];
  const bench = await runCmd(process.execPath, ["__hidden__/bench.mjs"], { cwd: s, timeoutMs: 90_000, env: { ...process.env, ...ctx.env, NODE_NO_WARNINGS: "1" } });
  const line = bench.stdout.split(/\r?\n/).find((l) => l.startsWith("@@BENCH "));
  if (line) {
    const r = JSON.parse(line.slice(8));
    const round = (x) => Math.round(x * 10) / 10;
    Object.assign(metrics, {
      indexMs: round(r.indexMs),
      repeatedQueries200Ms: round(r.mixedQueryMs),
      uniqueQueries200Ms: round(r.uniqueQueryMs),
      totalMs: round(r.indexMs + r.mixedQueryMs),
    });
  } else {
    notes.push(`benchmark did not complete${bench.timedOut ? " (timed out)" : ""}: ${bench.stderr.slice(0, 300)}`);
  }
  const src = await readFile(path.join(ctx.workspace, "search.mjs"), "utf8").catch(() => null);
  if (src != null) metrics.searchLines = src.split(/\r?\n/).length;
  const diff = await diffFromRoot(ctx.workspace);
  if (diff) Object.assign(metrics, { linesAdded: diff.added, linesRemoved: diff.removed, filesChanged: diff.files.length });
  return summarize(checks, { metrics, notes });
}
