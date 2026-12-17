// Shared helpers for graders. Graders live in tasks/<id>/grader/ (outside any
// candidate workspace) and always copy the candidate workspace into a scratch
// directory before adding hidden tests, so hidden material never touches the
// workspace the model used.
import { spawn } from "node:child_process";
import { cp, mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const JSON_REPORTER = path.join(HERE, "json-reporter.mjs");

export function check(id, pass, detail = "", group = "hidden") {
  return { id, pass: Boolean(pass), detail: detail == null ? "" : String(detail).slice(0, 500), group };
}

/** Build a grader result from checks. `passRule` can override the default all-checks-pass rule. */
export function summarize(checks, { metrics = {}, notes = [], passRule } = {}) {
  const byGroup = {};
  for (const c of checks) {
    const g = (byGroup[c.group] ??= { passed: 0, total: 0 });
    g.total += 1;
    if (c.pass) g.passed += 1;
  }
  const passed = checks.filter((c) => c.pass).length;
  const pass = passRule ? passRule(byGroup, checks) : passed === checks.length && checks.length > 0;
  return { status: "graded", score: passed, max: checks.length, pass, groups: byGroup, checks, metrics, notes };
}

export function blocked(reason, extra = {}) {
  return { status: "blocked", score: null, max: null, pass: null, groups: {}, checks: [], metrics: {}, notes: [reason], ...extra };
}

export function runCmd(cmd, args, { cwd, timeoutMs = 120_000, env, input } = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let child;
    try {
      child = spawn(cmd, args, { cwd, env: env ?? process.env, windowsHide: true, shell: false, detached: process.platform !== "win32" });
    } catch (err) {
      resolve({ code: -1, stdout, stderr: String(err), timedOut, ms: 0, spawnError: true });
      return;
    }
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
    }, timeoutMs);
    child.stdout?.on("data", (d) => { if (stdout.length < 4_000_000) stdout += d; });
    child.stderr?.on("data", (d) => { if (stderr.length < 4_000_000) stderr += d; });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: stderr + String(err), timedOut, ms: Date.now() - started, spawnError: true });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut, ms: Date.now() - started });
    });
    if (input != null) child.stdin.end(input);
    else child.stdin?.end();
  });
}

function killTree(child) {
  if (!child?.pid) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
  } else {
    try { process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); }
  }
}

/** Copy a directory tree, skipping VCS and build output. */
export async function copyTree(src, dst, { exclude = [".git", "node_modules", "target", ".build"] } = {}) {
  await mkdir(dst, { recursive: true });
  await cp(src, dst, { recursive: true, filter: (p) => !exclude.includes(path.basename(p)) });
}

export async function freshDir(dir) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function exists(p) {
  try { await stat(p); return true; } catch { return false; }
}

export async function readText(p) {
  try { return await readFile(p, "utf8"); } catch { return null; }
}

export async function listFiles(dir, base = dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if ([".git", "node_modules", "target", ".build"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await listFiles(p, base)));
    else out.push(path.relative(base, p).split(path.sep).join("/"));
  }
  return out;
}

/**
 * Run node:test files with a JSON reporter and return per-test outcomes.
 * Only leaf tests are counted; suites are skipped.
 */
export async function runNodeTests({ cwd, files, timeoutMs = 120_000, env, perTestTimeoutMs = 30_000 }) {
  const args = [
    "--test",
    `--test-timeout=${perTestTimeoutMs}`,
    "--test-concurrency=1",
    `--test-reporter=${pathToFileURL(JSON_REPORTER).href}`,
    "--test-reporter-destination=stdout",
    ...files,
  ];
  const res = await runCmd(process.execPath, args, { cwd, timeoutMs, env: { ...process.env, ...env, NODE_NO_WARNINGS: "1" } });
  const tests = [];
  for (const line of res.stdout.split(/\r?\n/)) {
    if (!line.startsWith("@@T ")) continue;
    try { tests.push(JSON.parse(line.slice(4))); } catch { /* ignore */ }
  }
  return { tests, passed: tests.filter((t) => t.pass).length, total: tests.length, raw: res };
}

/** Map test outcomes to checks; any expected test missing from output counts as failed. */
export function testsToChecks(result, expectedNames, group) {
  const byName = new Map(result.tests.map((t) => [t.name, t]));
  return expectedNames.map((name) => {
    const t = byName.get(name);
    const detail = t ? (t.pass ? "" : t.error ?? "failed") : "not run (crash, timeout or missing export?)";
    return check(`${group}:${name}`, t?.pass, detail, group);
  });
}

/** Lines added/removed in the workspace relative to the root (fixture) commit, including untracked files. */
export async function diffFromRoot(workspace) {
  // Only operate on a workspace that is its own git root; never on an enclosing repository.
  const top = await runCmd("git", ["rev-parse", "--show-toplevel"], { cwd: workspace, timeoutMs: 20_000 });
  if (top.code !== 0 || path.resolve(top.stdout.trim()).toLowerCase() !== path.resolve(workspace).toLowerCase()) return null;
  const root = await runCmd("git", ["rev-list", "--max-parents=0", "HEAD"], { cwd: workspace, timeoutMs: 20_000 });
  const rootSha = root.stdout.trim().split(/\s+/)[0];
  if (!rootSha) return null;
  await runCmd("git", ["add", "-A", "--intent-to-add", "."], { cwd: workspace, timeoutMs: 20_000 });
  const res = await runCmd("git", ["diff", "--numstat", rootSha], { cwd: workspace, timeoutMs: 20_000 });
  let added = 0;
  let removed = 0;
  const files = [];
  for (const line of res.stdout.split(/\r?\n/)) {
    const m = line.match(/^(\d+|-)\t(\d+|-)\t(.+)$/);
    if (!m) continue;
    added += m[1] === "-" ? 0 : Number(m[1]);
    removed += m[2] === "-" ? 0 : Number(m[2]);
    files.push(m[3]);
  }
  return { added, removed, files };
}

/** Locate a toolchain binary on PATH (returns absolute path or null). */
export async function which(bin) {
  const cmd = process.platform === "win32" ? "where.exe" : "which";
  const res = await runCmd(cmd, [bin], { timeoutMs: 10_000 });
  if (res.code !== 0) return null;
  return res.stdout.split(/\r?\n/).map((s) => s.trim()).find(Boolean) ?? null;
}
