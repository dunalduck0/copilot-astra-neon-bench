import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { toolCmd } from "../../../src/toolchains.mjs";
import { blocked, check, copyTree, diffFromRoot, exists, runCmd, summarize } from "../../../src/grading/helpers.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODULE = "ReleaseKitTests";

export const PUBLIC_TESTS = ["testParseAndFormatSemVer", "testLicenseKeyRoundTrip", "testDownloadURLBasics", "testManifestParseAndLatest"];
export const HIDDEN_TESTS = [
  "testSemVerRejectsComponentOverflow",
  "testSemVerRejectsLeadingZeros",
  "testSemVerRejectsMalformed",
  "testSemVerPrereleasePrecedence",
  "testSemVerBuildMetadataIgnored",
  "testSemVerBumps",
  "testLicenseRejectsNonASCIILetters",
  "testLicenseNormalizationAndChecksum",
  "testURLValidationEdgeCases",
  "testURLNormalization",
  "testDateLeapYears",
  "testManifestSortingAndLatest",
  "testManifestRejectsDuplicatesAndBadLines",
  "testValuesCrossConcurrencyDomains",
];
const SUITES = [
  { cls: "PublicTests", group: "public", names: PUBLIC_TESTS },
  { cls: "HiddenTests", group: "hidden", names: HIDDEN_TESTS },
];

function swift(args, cwd, env, timeoutMs) {
  const [cmd, argv] = toolCmd("swift", args);
  return runCmd(cmd, argv, { cwd, env, timeoutMs });
}

/**
 * Parse XCTest case lines. Handles the Darwin format
 * `Test Case '-[ReleaseKitTests.HiddenTests testX]' passed (0.001 seconds).`
 * and the Linux format `Test Case 'HiddenTests.testX' failed (0.001 seconds)`.
 * Returns Map("Class.test" -> "started" | "passed" | "failed" | "skipped").
 */
export function parseXCTest(text, into = new Map()) {
  const re = /Test Case '(?:-\[(?:[\w]+\.)?(\w+) (\w+)\]|(?:[\w]+\.)?(\w+)\.(\w+))' (started|passed|failed|skipped)/g;
  for (const m of text.matchAll(re)) {
    const key = `${m[1] ?? m[3]}.${m[2] ?? m[4]}`;
    const prev = into.get(key);
    if (m[5] === "started" && prev && prev !== "started") continue;
    if (prev === "failed" && m[5] === "passed") continue;
    into.set(key, m[5]);
  }
  return into;
}

function failureDetail(text, cls, name) {
  const lines = text.split(/\r?\n/).filter((l) => l.includes(name) && /error|fail/i.test(l) && !/^Test Case/.test(l));
  return lines.slice(0, 4).map((l) => l.replace(/^.*?(Tests\/ReleaseKitTests\/)/, "$1").trim()).join("\n").slice(0, 800);
}

function buildSnippet(text) {
  const lines = text.split(/\r?\n/);
  const errs = lines.filter((l) => /\berror:/.test(l));
  return (errs.length ? errs.slice(0, 8) : lines.slice(-8)).join("\n").slice(0, 1500);
}

/** Warnings attributed to the candidate's library sources (not the test targets). */
export function sourceWarnings(text) {
  const set = new Set();
  for (const l of text.split(/\r?\n/)) {
    if (/Sources[\\/]ReleaseKit[\\/][^:]+\.swift:\d+:\d+: warning:/.test(l)) set.add(l.replace(/^.*?(Sources[\\/])/, "$1").trim());
  }
  return [...set];
}

async function swiftSources(dir) {
  const out = [];
  if (!(await exists(dir))) return out;
  for (const e of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (e.isFile() && e.name.endsWith(".swift")) out.push(path.join(e.parentPath ?? e.path, e.name));
  }
  return out;
}

async function staticChecks(root) {
  const checks = [];
  const pkgPath = path.join(root, "Package.swift");
  const pkg = (await exists(pkgPath)) ? await readFile(pkgPath, "utf8") : "";
  const firstLine = pkg.split(/\r?\n/)[0] ?? "";
  const tools = firstLine.match(/swift-tools-version:\s*(\d+)\.(\d+)/);
  const toolsOk = !!tools && Number(tools[1]) >= 6;
  const downgraded = /\.v[345]\b|\.version\s*\(\s*"[345]|unsafeFlags|-swift-version|StrictConcurrency\s*=\s*minimal/.test(pkg);
  checks.push(check("static:swift6-language-mode", toolsOk && !downgraded, toolsOk ? (downgraded ? "Package.swift overrides the language mode / flags" : "") : `tools version line: ${firstLine}`, "static"));
  checks.push(check("static:no-dependencies", pkg !== "" && !/\.package\s*\(/.test(pkg), !pkg ? "Package.swift missing" : /\.package\s*\(/.test(pkg) ? "Package.swift declares package dependencies" : "", "static"));

  const escapes = [];
  for (const file of await swiftSources(path.join(root, "Sources"))) {
    const text = await readFile(file, "utf8");
    for (const [re, label] of [
      [/@unchecked\s+Sendable/, "@unchecked Sendable"],
      [/nonisolated\s*\(\s*unsafe\s*\)/, "nonisolated(unsafe)"],
      [/@preconcurrency/, "@preconcurrency"],
      [/\bimport\s+Foundation\b/, "import Foundation"],
    ]) if (re.test(text)) escapes.push(`${path.relative(root, file)}: ${label}`);
  }
  checks.push(check("static:no-concurrency-escape-hatches", escapes.length === 0, escapes.join("; "), "static"));
  return checks;
}

export default async function grade(ctx) {
  const root = ctx.scratchDir;
  await copyTree(ctx.workspace, root);
  const env = { ...ctx.env };
  const probe = await swift(["--version"], root, env, 120_000);
  if (probe.code !== 0) return blocked("swift not available");

  const checks = await staticChecks(root);

  const testsDir = path.join(root, "Tests", MODULE);
  await mkdir(testsDir, { recursive: true });
  await writeFile(path.join(testsDir, "HiddenTests.swift"), await readFile(path.join(HERE, "HiddenTests.swift"), "utf8"));

  // Index-store writes on WSL-mounted Windows drives occasionally fail with a transient rename error; retry those.
  let build;
  let buildOut = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    build = await swift(["build", "--build-tests"], root, env, 10 * 60_000);
    buildOut += `${build.stdout}\n${build.stderr}\n`;
    if (build.code === 0 || build.timedOut || !/writing index record file|failed to rename/.test(`${build.stdout}${build.stderr}`)) break;
  }
  const built = build.code === 0;
  const warnings = built ? sourceWarnings(buildOut) : [];
  checks.push(check("build:compiles", built, built ? "" : build.timedOut ? "timeout" : buildSnippet(buildOut), "build"));
  checks.push(check("build:no-warnings", built && warnings.length === 0, built ? warnings.slice(0, 6).join("\n") : "build failed", "build"));

  const results = new Map();
  let testOut = "";
  if (built) {
    const run = await swift(["test", "--skip-build"], root, env, 8 * 60_000);
    testOut = `${run.stdout}\n${run.stderr}`;
    parseXCTest(testOut, results);
    // A crashing test (e.g. fatalError) aborts the whole XCTest process; rerun anything left unresolved one by one.
    for (const { cls, names } of SUITES) {
      for (const name of names) {
        const key = `${cls}.${name}`;
        const state = results.get(key);
        if (state === "passed" || state === "failed") continue;
        if (state === "started") {
          results.set(key, "crashed");
          continue;
        }
        const one = await swift(["test", "--skip-build", "--filter", `^${MODULE}\\.${cls}/${name}$`], root, env, 3 * 60_000);
        const oneOut = `${one.stdout}\n${one.stderr}`;
        testOut += `\n${oneOut}`;
        const sub = parseXCTest(oneOut);
        const s = sub.get(key);
        results.set(key, s === "started" || (!s && one.code !== 0) ? "crashed" : s ?? "not run");
      }
    }
  }

  for (const { cls, group, names } of SUITES) {
    for (const name of names) {
      const state = results.get(`${cls}.${name}`);
      let detail = "";
      if (!built) detail = `compile error: ${buildSnippet(buildOut)}`;
      else if (state === "failed") detail = failureDetail(testOut, cls, name) || "failed";
      else if (state !== "passed") detail = state ?? "not run";
      checks.push(check(`${group}:${name}`, state === "passed", detail, group));
    }
  }

  const diff = await diffFromRoot(ctx.workspace);
  const metrics = {
    filesChanged: diff?.files?.length ?? null,
    linesAdded: diff?.added ?? null,
    linesRemoved: diff?.removed ?? null,
    sourceWarnings: built ? warnings.length : null,
  };
  return summarize(checks, { metrics });
}
