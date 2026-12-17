// Validates graders without any model calls:
//   reference  = starter + reference/ overlay (+ reference/answer.md) must PASS
//   baseline   = untouched starter (empty answer) must NOT pass when baselineShouldFail
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { blocked, freshDir } from "./grading/helpers.mjs";
import { buildTask, loadGrader, loadTasks } from "./tasks.mjs";
import { createWorkspace } from "./workspace.mjs";
import { detectToolchains, missingRequirements, toolchainEnv } from "./toolchains.mjs";

export async function selftest({ tasks: filter, config = {}, keep = false, log = console.log } = {}) {
  const tasks = await loadTasks(filter);
  const root = await mkdtemp(path.join(os.tmpdir(), "cab-selftest-"));
  const env = await toolchainEnv(config, path.join(root, "shims"));
  const tc = await detectToolchains(env);
  log(`toolchains: ${JSON.stringify(tc)}`);
  const results = [];
  for (const task of tasks) {
    await buildTask(task);
    const grade = await loadGrader(task);
    const missing = missingRequirements(task, tc);
    for (const variant of ["reference", "baseline"]) {
      if (variant === "baseline" && !task.baselineShouldFail) continue;
      const ws = path.join(root, task.id, variant, "ws");
      const scratch = await freshDir(path.join(root, task.id, variant, "scratch"));
      const refDir = path.join(task.dir, "reference");
      await createWorkspace(task, ws, { overlay: variant === "reference" ? refDir : undefined });
      const answerFile = path.join(refDir, "answer.md");
      const answer = variant === "reference" && existsSync(answerFile) ? await readFile(answerFile, "utf8") : "";
      const started = Date.now();
      let r;
      if (missing.length) r = blocked(`missing toolchain: ${missing.join(", ")}`);
      else {
        try {
          r = await grade({ workspace: ws, answer, taskDir: task.dir, scratchDir: scratch, env, toolchains: tc, log: () => {} });
        } catch (err) {
          r = { status: "error", pass: false, score: 0, max: 0, checks: [], notes: [String(err?.stack ?? err)] };
        }
      }
      const expectPass = variant === "reference";
      const ok = r.status === "blocked" ? null : expectPass ? r.pass === true : r.pass === false;
      const label = ok === null ? "BLOCKED" : ok ? "ok" : "UNEXPECTED";
      log(`${label.padEnd(10)} ${task.id.padEnd(28)} ${variant.padEnd(9)} ${r.status} ${r.score ?? "-"}/${r.max ?? "-"} pass=${r.pass} ${((Date.now() - started) / 1000).toFixed(1)}s`);
      if (ok === false) {
        for (const c of r.checks.filter((c) => c.pass !== expectPass).slice(0, 12)) log(`    ${c.pass ? "PASS" : "FAIL"} ${c.id} ${c.detail}`);
        for (const n of r.notes ?? []) log(`    note: ${String(n).slice(0, 800)}`);
      }
      results.push({ task: task.id, variant, ok, status: r.status, score: r.score, max: r.max, pass: r.pass });
    }
  }
  if (!keep) await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  else log(`kept selftest dir: ${root}`);
  return results;
}
