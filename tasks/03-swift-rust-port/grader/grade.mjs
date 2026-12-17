import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blocked, check, copyTree, diffFromRoot, exists, runCmd, summarize } from "../../../src/grading/helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CARGO = process.platform === "win32" ? "cargo.exe" : "cargo";

export const PUBLIC_TESTS = ["semver_parse_and_display", "license_key_roundtrip", "manifest_parse_basic"];
export const HIDDEN_TESTS = [
  "hidden_semver_rejects_component_overflow",
  "hidden_semver_rejects_leading_zeros",
  "hidden_semver_rejects_malformed",
  "hidden_semver_prerelease_precedence",
  "hidden_semver_build_metadata_ignored",
  "hidden_semver_bumps",
  "hidden_license_rejects_non_ascii_letters",
  "hidden_license_normalization_and_checksum",
  "hidden_url_validation_edge_cases",
  "hidden_url_normalization",
  "hidden_date_leap_years",
  "hidden_manifest_duplicates_and_latest",
];

function errorSnippet(text) {
  const lines = text.split(/\r?\n/);
  const i = lines.findIndex((l) => /^error(\[E\d+\])?:/.test(l));
  return (i >= 0 ? lines.slice(i, i + 8) : lines.slice(-8)).join("\n");
}

/** Run one integration-test target and map libtest lines to checks. */
async function runTestTarget(rustDir, env, target, names, group) {
  const res = await runCmd(CARGO, ["test", "--no-fail-fast", "--test", target, "--", "--test-threads=1"], {
    cwd: rustDir,
    env,
    timeoutMs: 6 * 60_000,
  });
  const out = `${res.stdout}\n${res.stderr}`;
  const outcomes = new Map();
  for (const m of res.stdout.matchAll(/^test (\S+) \.\.\. (ok|FAILED|ignored)/gm)) outcomes.set(m[1], m[2]);
  const ran = /^test result:/m.test(res.stdout);
  return names.map((name) => {
    const o = outcomes.get(name);
    if (o === "ok") return check(`${group}:${name}`, true, "", group);
    let detail;
    if (res.timedOut) detail = "timeout";
    else if (!ran) detail = `compile error: ${errorSnippet(out)}`;
    else if (o === "FAILED") {
      const sec = res.stdout.split(`---- ${name} stdout ----`)[1] ?? "";
      detail = sec.split(/\n---- |\nfailures:/)[0].trim() || "failed";
    } else detail = o ? o : "not run (missing test?)";
    return check(`${group}:${name}`, false, detail, group);
  });
}

function dependencyEntries(toml) {
  const found = [];
  let section = null;
  for (const raw of toml.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const h = line.match(/^\[+([^\]]+)\]+$/);
    if (h) {
      section = h[1].trim();
      if (/(^|\.)(dev-|build-)?dependencies(\.|$)/.test(section) && section.includes(".")) found.push(`[${section}]`);
      continue;
    }
    if (section && /(^|\.)(dev-|build-)?dependencies$/.test(section)) found.push(`${section}: ${line}`);
  }
  return found;
}

async function rustLines(dir) {
  let total = 0;
  if (!(await exists(dir))) return 0;
  for (const e of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!e.isFile() || !e.name.endsWith(".rs")) continue;
    const text = await readFile(path.join(e.parentPath ?? e.path, e.name), "utf8");
    total += text.split(/\r?\n/).filter((l) => l.trim()).length;
  }
  return total;
}

export default async function grade(ctx) {
  await copyTree(ctx.workspace, ctx.scratchDir);
  const rustDir = path.join(ctx.scratchDir, "rust");
  const env = { ...ctx.env, CARGO_TARGET_DIR: path.join(ctx.scratchDir, "target"), CARGO_TERM_COLOR: "never" };
  const probe = await runCmd(CARGO, ["clippy", "--version"], { env, timeoutMs: 60_000 });
  if (probe.code !== 0) return blocked("cargo/clippy not available");

  const checks = [];
  const tomlPath = path.join(rustDir, "Cargo.toml");
  const toml = (await exists(tomlPath)) ? await readFile(tomlPath, "utf8") : null;
  const deps = toml == null ? ["Cargo.toml missing"] : dependencyEntries(toml);
  checks.push(check("static:no-external-crates", toml != null && deps.length === 0, deps.join("; "), "static"));

  // Lint before hidden tests are added so only the candidate's own code is linted.
  const lint = await runCmd(CARGO, ["clippy", "--all-targets", "--", "-D", "warnings"], { cwd: rustDir, env, timeoutMs: 6 * 60_000 });
  checks.push(check("lint:clippy-clean", lint.code === 0, lint.code === 0 ? "" : lint.timedOut ? "timeout" : errorSnippet(lint.stderr), "lint"));

  await mkdir(path.join(rustDir, "tests"), { recursive: true });
  await writeFile(path.join(rustDir, "tests", "hidden.rs"), await readFile(path.join(HERE, "hidden.rs"), "utf8"));
  checks.push(...(await runTestTarget(rustDir, env, "public", PUBLIC_TESTS, "public")));
  checks.push(...(await runTestTarget(rustDir, env, "hidden", HIDDEN_TESTS, "hidden")));

  const diff = await diffFromRoot(ctx.workspace);
  const rustFiles = (diff?.files ?? []).filter((f) => f.startsWith("rust/"));
  const swiftFiles = (diff?.files ?? []).filter((f) => f.startsWith("swift/"));
  const metrics = {
    rustFilesChanged: rustFiles.length,
    swiftFilesChanged: swiftFiles.length,
    linesAdded: diff?.added ?? null,
    linesRemoved: diff?.removed ?? null,
    rustSrcLines: await rustLines(path.join(ctx.workspace, "rust", "src")),
  };
  const notes = swiftFiles.length ? [`candidate modified Swift reference files: ${swiftFiles.join(", ")}`] : [];
  return summarize(checks, { metrics, notes });
}
