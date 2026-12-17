import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { listFiles } from "./grading/helpers.mjs";

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const TASKS_DIR = path.join(REPO_ROOT, "tasks");

export async function loadTasks(filter) {
  const ids = (await readdir(TASKS_DIR, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
  const tasks = [];
  for (const id of ids) {
    const file = path.join(TASKS_DIR, id, "task.json");
    if (!existsSync(file)) continue;
    const t = JSON.parse(await readFile(file, "utf8"));
    if (t.id !== id) throw new Error(`task.json id ${t.id} does not match folder ${id}`);
    t.dir = path.join(TASKS_DIR, id);
    tasks.push(t);
  }
  tasks.sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.id.localeCompare(b.id));
  if (!filter || filter.length === 0) return tasks.filter((t) => !t.hidden);
  const wanted = new Set(filter);
  const out = tasks.filter((t) => wanted.has(t.id) || wanted.has(String(t.order).padStart(2, "0")));
  const missing = [...wanted].filter((w) => !out.some((t) => t.id === w || String(t.order).padStart(2, "0") === w));
  if (missing.length) throw new Error(`Unknown task(s): ${missing.join(", ")}`);
  return out;
}

/** Render prompt.md, inlining {{file:...}} placeholders. */
export async function renderPrompt(task) {
  const raw = await readFile(path.join(task.dir, task.prompt ?? "prompt.md"), "utf8");
  const parts = [];
  let last = 0;
  for (const m of raw.matchAll(/\{\{file:([^}]+)\}\}/g)) {
    parts.push(raw.slice(last, m.index));
    const p = path.join(task.dir, m[1].trim());
    if (!existsSync(p)) throw new Error(`${task.id}: prompt references ${m[1]} which does not exist (run build-fixtures?)`);
    parts.push(await readFile(p, "utf8"));
    last = m.index + m[0].length;
  }
  parts.push(raw.slice(last));
  return parts.join("");
}

export async function buildTask(task, { force = false } = {}) {
  if (!task.build) return false;
  const mod = await import(pathToFileURL(path.join(task.dir, task.build)).href);
  await mod.default({ taskDir: task.dir, force });
  return true;
}

export async function loadGrader(task) {
  const mod = await import(pathToFileURL(path.join(task.dir, task.grader ?? "grader/grade.mjs")).href);
  return mod.default;
}

export function sha256(data) {
  return createHash("sha256").update(data).digest("hex");
}

/** Stable hash of a directory tree (paths + contents) to prove both models got identical input. */
export async function treeHash(dir) {
  if (!existsSync(dir)) return null;
  const h = createHash("sha256");
  for (const f of (await listFiles(dir)).sort()) {
    h.update(f + "\0");
    h.update(await readFile(path.join(dir, f)));
    h.update("\0");
  }
  return h.digest("hex");
}
