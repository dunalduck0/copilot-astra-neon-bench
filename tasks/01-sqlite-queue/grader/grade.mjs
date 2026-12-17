import { cp, readFile } from "node:fs/promises";
import path from "node:path";
import { copyTree, diffFromRoot, runNodeTests, summarize, testsToChecks } from "../../../src/grading/helpers.mjs";

const PUBLIC = ["enqueue, claim and complete a job", "same tenant and idempotency key is deduplicated"];
const HIDDEN = [
  "idempotency keys are scoped per tenant",
  "dedup returns the existing job and never merges keyless jobs",
  "a job whose lease expired can be claimed again",
  "an active lease is not handed to another worker",
  "concurrent claims from two connections never share a job",
  "a stale worker cannot complete a re-claimed job",
  "a stale worker cannot fail a re-claimed job",
  "retry backoff grows exponentially and is capped",
  "a job runs exactly maxAttempts times and then is dead",
  "worker runs handlers with bounded concurrency",
  "a throwing handler is isolated and recorded as a failure",
];

export default async function grade(ctx) {
  const s = ctx.scratchDir;
  await copyTree(ctx.workspace, s);
  // Run the original public tests (not the candidate's possibly edited copy) plus the hidden suite.
  await cp(path.join(ctx.taskDir, "starter", "test"), path.join(s, "__public__"), { recursive: true });
  await cp(path.join(ctx.taskDir, "grader", "hidden"), path.join(s, "__hidden__"), { recursive: true });

  const pub = await runNodeTests({ cwd: s, files: ["__public__/queue.test.mjs"], env: ctx.env, timeoutMs: 60_000, perTestTimeoutMs: 15_000 });
  const hid = await runNodeTests({ cwd: s, files: ["__hidden__/queue.hidden.test.mjs"], env: ctx.env, timeoutMs: 90_000, perTestTimeoutMs: 15_000 });
  const checks = [...testsToChecks(pub, PUBLIC, "public"), ...testsToChecks(hid, HIDDEN, "hidden")];

  const metrics = {};
  const queueSrc = await readFile(path.join(ctx.workspace, "queue.mjs"), "utf8").catch(() => null);
  if (queueSrc != null) metrics.queueLines = queueSrc.split(/\r?\n/).length;
  const diff = await diffFromRoot(ctx.workspace);
  if (diff) Object.assign(metrics, { linesAdded: diff.added, linesRemoved: diff.removed, filesChanged: diff.files.length });
  const notes = [];
  if (hid.raw.timedOut) notes.push("hidden suite timed out");
  return summarize(checks, { metrics, notes });
}
