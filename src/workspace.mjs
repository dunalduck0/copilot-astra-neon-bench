import { mkdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { copyTree, runCmd } from "./grading/helpers.mjs";

const GIT_ENV = {
  GIT_AUTHOR_NAME: "bench",
  GIT_AUTHOR_EMAIL: "bench@example.invalid",
  GIT_COMMITTER_NAME: "bench",
  GIT_COMMITTER_EMAIL: "bench@example.invalid",
  GIT_AUTHOR_DATE: "2026-01-01T00:00:00Z",
  GIT_COMMITTER_DATE: "2026-01-01T00:00:00Z",
};

/**
 * Create a fresh candidate workspace: copy the task's starter (if any), then
 * `git init` with a single deterministic root commit so graders can diff from it.
 * The workspace is always outside the repository and contains no grader files.
 */
export async function createWorkspace(task, dir, { overlay } = {}) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const starter = path.join(task.dir, task.starter ?? "starter");
  if (existsSync(starter)) await copyTree(starter, dir);
  if (!existsSync(path.join(dir, ".gitignore"))) {
    await writeFile(path.join(dir, ".gitignore"), "node_modules/\ntarget/\n.build/\n");
  }
  const env = { ...process.env, ...GIT_ENV };
  const git = (...args) => runCmd("git", args, { cwd: dir, env, timeoutMs: 30_000 });
  await git("init", "-q", "-b", "main");
  await git("config", "core.autocrlf", "false");
  await git("config", "commit.gpgsign", "false");
  await git("add", "-A");
  await git("commit", "-q", "--allow-empty", "-m", "fixture");
  if (overlay && existsSync(overlay)) {
    await copyTree(overlay, dir, { exclude: [".git", "node_modules", "target", ".build", "answer.md"] });
  }
  return dir;
}
