#!/usr/bin/env node
import { parseArgs } from "node:util";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { REPO_ROOT, buildTask, loadTasks } from "./tasks.mjs";

const USAGE = `copilot-astra-neon-bench

Usage: node src/cli.mjs <command> [options]

Commands:
  models            Discover models via the Copilot SDK; show explicit IDs, efforts, media types
  preflight         Auth, model availability, toolchains, quota snapshot (no model calls)
  build-fixtures    Generate deterministic fixtures (corpora, video frames, audio)
  selftest          Validate graders against reference solutions and untouched starters (no model calls)
  run               Run paired benchmark sessions (see --dry-run, --tasks, --profile)
  grade <runDir>    Re-grade an existing run directory
  report [runDir]   Render a Markdown scoreboard from runs/*/results.jsonl

Common options:
  --tasks a,b       Task ids (or two-digit order numbers)
  --config file     Config file (default bench.config.json, merged with bench.local.json)

run options:
  --models a,b              Explicit Copilot model IDs (default from config). "auto" is rejected.
  --profile name            equal-medium | equal-high | published-effort
  --effort level            Force one effort for every model (must be supported by each)
  --dry-run                 Print the plan only
  --yes                     Required for live model calls
  --max-credits-per-run N   Abort a session once it reports N AI credits
  --max-credits-total N     Stop scheduling once cumulative AI credits reach N
  --repeat N                Repeat each pair N times (default 1)
  --out dir                 Run directory (default runs/<timestamp>)
  --keep-workspaces         Keep candidate workspaces after grading
`;

export async function loadConfig(file) {
  const base = JSON.parse(await readFile(path.resolve(file ?? path.join(REPO_ROOT, "bench.config.json")), "utf8"));
  const local = path.join(REPO_ROOT, "bench.local.json");
  if (!file && existsSync(local)) {
    const o = JSON.parse(await readFile(local, "utf8"));
    for (const [k, v] of Object.entries(o)) base[k] = v && typeof v === "object" && !Array.isArray(v) ? { ...base[k], ...v } : v;
  }
  return base;
}

const list = (s) => (s ? String(s).split(",").map((x) => x.trim()).filter(Boolean) : undefined);

async function main() {
  const { values: o, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      tasks: { type: "string" },
      models: { type: "string" },
      profile: { type: "string" },
      effort: { type: "string" },
      config: { type: "string" },
      "dry-run": { type: "boolean" },
      yes: { type: "boolean" },
      "max-credits-per-run": { type: "string" },
      "max-credits-total": { type: "string" },
      repeat: { type: "string" },
      out: { type: "string" },
      "keep-workspaces": { type: "boolean" },
      keep: { type: "boolean" },
      force: { type: "boolean" },
      json: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  const [cmd, ...rest] = positionals;
  if (!cmd || o.help) {
    console.log(USAGE);
    return;
  }
  const config = await loadConfig(o.config);
  const tasks = list(o.tasks);

  switch (cmd) {
    case "build-fixtures": {
      for (const t of await loadTasks(tasks)) {
        if (await buildTask(t, { force: o.force })) console.log(`built ${t.id}`);
      }
      return;
    }
    case "selftest": {
      const { selftest } = await import("./selftest.mjs");
      const res = await selftest({ tasks, config: config.toolchains, keep: o.keep });
      const bad = res.filter((r) => r.ok === false);
      const blockedN = res.filter((r) => r.ok === null).length;
      console.log(`\n${res.length - bad.length - blockedN} ok, ${bad.length} unexpected, ${blockedN} blocked`);
      process.exitCode = bad.length ? 1 : 0;
      return;
    }
    case "models": {
      const { discoverModels } = await import("./models.mjs");
      const out = await discoverModels({ config, ids: list(o.models) ?? config.models });
      if (o.json) console.log(JSON.stringify(out, null, 2));
      return;
    }
    case "preflight": {
      const { preflight } = await import("./runner.mjs");
      await preflight({ config, models: list(o.models) ?? config.models, tasks });
      return;
    }
    case "run": {
      const { run } = await import("./runner.mjs");
      await run({
        config,
        tasks,
        models: list(o.models) ?? config.models,
        profile: o.profile ?? config.defaultProfile,
        effort: o.effort,
        dryRun: o["dry-run"],
        yes: o.yes,
        maxCreditsPerRun: o["max-credits-per-run"] != null ? Number(o["max-credits-per-run"]) : config.budget?.maxCreditsPerRun,
        maxCreditsTotal: o["max-credits-total"] != null ? Number(o["max-credits-total"]) : config.budget?.maxCreditsTotal,
        repeat: Number(o.repeat ?? 1),
        out: o.out,
        keepWorkspaces: o["keep-workspaces"],
      });
      return;
    }
    case "grade": {
      const { regrade } = await import("./runner.mjs");
      await regrade({ config, runDir: rest[0], tasks });
      return;
    }
    case "report": {
      const { report } = await import("./report.mjs");
      console.log(await report({ runDir: rest[0] }));
      return;
    }
    default:
      console.error(`Unknown command: ${cmd}\n`);
      console.log(USAGE);
      process.exitCode = 2;
  }
}

main().catch((err) => {
  console.error(err?.stack ?? err);
  process.exitCode = 1;
});
