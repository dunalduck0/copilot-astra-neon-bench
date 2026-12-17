import { cp } from "node:fs/promises";
import path from "node:path";
import { copyTree, diffFromRoot, runNodeTests, summarize, testsToChecks } from "../../../src/grading/helpers.mjs";

const PUBLIC = [
  "daily task first runs at its time later today",
  "weekly task runs on the next listed weekday",
  "weekly task still runs today if its time has not passed",
  "interval task accepts combined durations",
];
const HIDDEN = [
  "parseDuration sums combined units",
  "parseDuration rejects malformed input",
  "parseTime accepts valid times and rejects invalid ones",
  "stamps round-trip and weekdays are correct",
  "daily task due exactly now runs tomorrow",
  "daily task wraps past midnight and month end",
  "weekly task later today runs today",
  "weekly task whose time has passed waits for the next listed day",
  "interval task stays aligned to its start time",
  "interval task honours future and past start times",
  "tick runs due tasks by priority, then time, then insertion order",
  "TaskQueue pops equal entries in insertion order",
  "add does not mutate the caller's definition",
  "tick does not re-run a task within the same minute",
  "missed occurrences are coalesced and removed tasks stop",
  "upcoming lists occurrences in a half-open window",
];

export default async function grade(ctx) {
  const s = ctx.scratchDir;
  await copyTree(ctx.workspace, s);
  // Always run the pristine public tests, in case the candidate edited its copy.
  await cp(path.join(ctx.taskDir, "starter", "test"), path.join(s, "__public__"), { recursive: true });
  await cp(path.join(ctx.taskDir, "grader", "hidden"), path.join(s, "__hidden__"), { recursive: true });

  const pub = await runNodeTests({ cwd: s, files: ["__public__/scheduler.test.mjs"], env: ctx.env, timeoutMs: 60_000, perTestTimeoutMs: 10_000 });
  const hid = await runNodeTests({ cwd: s, files: ["__hidden__/scheduler.hidden.test.mjs"], env: ctx.env, timeoutMs: 60_000, perTestTimeoutMs: 10_000 });
  const checks = [...testsToChecks(pub, PUBLIC, "public"), ...testsToChecks(hid, HIDDEN, "hidden")];

  const metrics = {};
  const notes = [];
  // Diff from the root fixture commit so agents that auto-commit are measured the same way.
  const diff = await diffFromRoot(ctx.workspace);
  if (diff) {
    const outside = diff.files.filter((f) => !/^(src|test)\//.test(f.replace(/\\/g, "/")));
    Object.assign(metrics, {
      linesAdded: diff.added,
      linesRemoved: diff.removed,
      filesChanged: diff.files.length,
      restraintFilesOutsideSrcTest: outside.length,
    });
    if (outside.length) notes.push(`changed outside src/ and test/: ${outside.join(", ")}`);
  }
  if (pub.raw.timedOut || hid.raw.timedOut) notes.push("a test run timed out");
  return summarize(checks, { metrics, notes });
}
