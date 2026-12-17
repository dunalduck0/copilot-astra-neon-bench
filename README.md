# copilot-astra-neon-bench

A paired benchmark of **GPT-6.3 Astra** (`gpt-6.3-astra`) and **Gemini 4 Neon**
(`gemini-4-neon`) run through the **GitHub Copilot SDK**, on a ten-task set reconstructed
from the public descriptions in Flavio Copes's
[GPT-6.3 Astra vs Gemini 4 Neon](https://flaviocopes.com/gpt-6-3-astra-vs-gemini-4-neon/)
and [How I test AI models](https://flaviocopes.com/how-i-test-ai-models/).

- Both models run in the **same harness** (Copilot runtime via `@github/copilot-sdk`),
  with explicit model IDs (never `auto`, never BYOK), an explicit reasoning effort
  validated against the SDK's advertised list, the byte-identical prompt and a fresh
  copy of the identical starter workspace.
- All fixtures, prompts and graders are **original reconstructions**, not the author's
  files (see [docs/PROVENANCE.md](docs/PROVENANCE.md)). Results are not directly
  comparable to the post, which used Codex CLI, Antigravity and vendor APIs.
- Cost is reported as **Copilot AI credits actually reported by the service**, kept
  separate from an optional **API-equivalent estimate**. Token fields the service did
  not report are shown as `n/r`, never as zero.
- Native MP4/audio input is **not available through Copilot** for either model; the
  video task runs in a labelled shared-derived mode (frames + WAV). See
  [docs/CAPABILITIES.md](docs/CAPABILITIES.md).

**Report:** [docs/REPORT.md](docs/REPORT.md) has charts and per-task results for the run with both
models at their provider's `medium` setting. Raw per-session tables are in [docs/RESULTS.md](docs/RESULTS.md).

## Tasks

| # | Task | Mode | Checks | Needs |
|---|---|---|---|---|
| 01 | Fix a buggy SQLite webhook job queue | agent | 2 public + 11 hidden tests | Node ≥ 22.5 |
| 02 | Rewrite a slow Markdown search engine | agent | 2 public + 9 hidden tests (incl. perf) | Node |
| 03 | Port a Swift 6 library to Rust | agent | 3 public + 12 hidden tests, clippy `-D warnings`, no deps | cargo + clippy |
| 04 | Catch a 400 ms glitch in a recording with audio (shared-derived frames + WAV) | agent | 10 answer checks | Chrome/Edge (fixture build) |
| 05 | Build a browser drum machine | agent | 11 static + 11 browser checks | Chrome/Edge |
| 06 | `model-bench 02`: 4-file JS scheduler bug fix | agent | 4 public + 16 hidden tests, diff from root | Node |
| 07 | `model-bench 03`: AI API cost & context estimator UI | agent | 10 static + 5 browser checks | Chrome/Edge |
| 08 | `model-bench 04`: 27-doc ~110k-token multi-hop retrieval | chat | 6 exact answers (incl. hallucination trap) | – |
| 09 | `model-bench 05`: constrained voice rewrite | chat | 28 → 0 tells + preservation | – |
| 10 | `model-bench 06`: Swift 6 package | agent | 4 public + 14 hidden XCTest, warning-free strict-concurrency build | Swift 6 |

## Quick start

```sh
npm install
npm run selftest            # validate every grader against reference + untouched starter (no model calls)
npm test                    # harness unit tests
npm run models              # explicit model IDs, efforts, media types from your Copilot catalog
npm run preflight           # auth, toolchains, per-task readiness, quota snapshot (no model calls)
npm run plan                # print the paired plan (no model calls)
npm run smoke               # tiny live check: 2 sessions at low effort, capped at 80 credits each
```

Authentication uses your existing Copilot login (for example `GH_TOKEN` or a Copilot CLI
login). This harness never writes the token to disk.

Full paired run (live model calls require explicit caps, in Copilot AI credits):

```sh
node src/cli.mjs run --yes --max-credits-per-run 600 --max-credits-total 4000
node src/cli.mjs run --yes --profile published-effort --max-credits-per-run 600 --max-credits-total 4000
node src/cli.mjs run --yes --tasks 01-sqlite-queue,09-mb05-voice-rewrite --repeat 3 --max-credits-per-run 300 --max-credits-total 2000
node src/cli.mjs report                      # Markdown scoreboard for the latest run
```

Profiles (`bench.config.json`): `equal-medium` (default; same setting name, `medium`, for both models), `equal-high`,
`published-effort` (per-task efforts as reported by the post; still the Copilot harness).
`--effort` forces one effort for every model; unsupported efforts are refused, not
downgraded.

## Output and privacy

Each run writes to `runs/<timestamp>/` (gitignored): `run.json` (versions, catalog
snapshot, prompt and starter hashes), `results.jsonl` (one record per session), and per
session `transcript.jsonl`, `answer.md`, `diff.patch`, `grade.json`, `calls.json` and
screenshots. These raw logs stay local by default; publish curated summaries instead.
Credentials, `bench.local.json`, `.env*` and run output are excluded by `.gitignore`.
Candidate workspaces live in the OS temp dir and are deleted after grading unless
`--keep-workspaces` is set.

## How it works

- `src/models.mjs`: catalog discovery and strict model/effort validation.
- `src/session.mjs`: one fresh Copilot runtime per session with an isolated
  `COPILOT_HOME`, tool allow-list, permission policy, usage metering, budget and timeout
  abort.
- `src/permissions.mjs`: workspace-confined file and shell permissions; web, MCP,
  skills, memory and sub-agents disabled.
- `src/runner.mjs`: paired plan, workspaces, grading, archiving, `results.jsonl`.
- `src/usage.mjs`: credits vs tokens vs API-equivalent estimate; model/effort/Auto/BYOK
  verification per call.
- `src/grading/`: grader helpers, a node:test JSON reporter and a zero-dependency
  headless Chrome driver (CDP over Node's built-in WebSocket).
- `tasks/<id>/`: see [docs/TASK_CONTRACT.md](docs/TASK_CONTRACT.md).

Methodology: [docs/METHODOLOGY.md](docs/METHODOLOGY.md). Toolchain setup (including
Swift via WSL without sudo): [docs/TOOLCHAINS.md](docs/TOOLCHAINS.md).

## Licence

MIT for the code, fixtures and docs in this repository (see `LICENSE`). Model names are
trademarks of their owners. Not affiliated with GitHub, OpenAI, Google or the author of
the referenced posts.
