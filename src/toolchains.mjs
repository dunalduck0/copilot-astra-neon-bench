// Toolchain discovery. Adds well-known user-level install locations to PATH for
// both the Copilot runtime (so models can run cargo/swift) and the graders.
// Both models in a pair always receive the identical environment.
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { runCmd } from "./grading/helpers.mjs";
import { findBrowser } from "./grading/browser.mjs";

const SEP = process.platform === "win32" ? ";" : ":";

/**
 * Optional config:
 *   cargoBin:     directory containing cargo (default ~/.cargo/bin when present)
 *   swiftWsl:     { distro, swiftBin } run Swift inside WSL from Windows through a shim
 */
export async function toolchainEnv(config = {}, shimDir) {
  const extra = [];
  const cargoBin = config.cargoBin ?? path.join(os.homedir(), ".cargo", "bin");
  if (existsSync(path.join(cargoBin, process.platform === "win32" ? "cargo.exe" : "cargo"))) extra.push(cargoBin);

  if (process.platform === "win32" && config.swiftWsl?.swiftBin && shimDir) {
    await mkdir(shimDir, { recursive: true });
    const { distro = "Ubuntu", swiftBin } = config.swiftWsl;
    // The shim forwards to Swift inside WSL with the current Windows directory mapped by --cd.
    const shim = `@echo off\r\nwsl.exe -d ${distro} --cd "%CD%" -- ${swiftBin} %*\r\n`;
    await writeFile(path.join(shimDir, "swift.cmd"), shim);
    extra.push(shimDir);
  }

  const env = { ...process.env };
  const pathKey = Object.keys(env).find((k) => k.toLowerCase() === "path") ?? "PATH";
  env[pathKey] = [...extra, env[pathKey]].join(SEP);
  return env;
}

export async function detectToolchains(env) {
  const probe = async (cmd, args) => {
    const r = await runCmd(cmd, args, { env, timeoutMs: 60_000 });
    return r.code === 0 ? (r.stdout || r.stderr).split(/\r?\n/).find(Boolean)?.trim() : null;
  };
  const win = process.platform === "win32";
  return {
    node: process.version,
    cargo: await probe(win ? "cargo.exe" : "cargo", ["--version"]),
    clippy: await probe(win ? "cargo.exe" : "cargo", ["clippy", "--version"]),
    swift: win ? await probe("cmd.exe", ["/d", "/c", "swift", "--version"]) : await probe("swift", ["--version"]),
    browser: findBrowser(),
    git: await probe("git", ["--version"]),
  };
}

export function missingRequirements(task, tc) {
  const missing = [];
  for (const r of task.requires ?? []) {
    if (r === "node") continue;
    if (r === "cargo" && !(tc.cargo && tc.clippy)) missing.push("cargo+clippy");
    if (r === "swift" && !tc.swift) missing.push("swift");
    if (r === "browser" && !tc.browser) missing.push("chrome/edge");
  }
  return missing;
}

/** Spawn helper for a toolchain command that may be a .cmd shim on Windows. */
export function toolCmd(name, args) {
  if (process.platform === "win32" && name === "swift") return ["cmd.exe", ["/d", "/c", "swift", ...args]];
  return [name, args];
}
