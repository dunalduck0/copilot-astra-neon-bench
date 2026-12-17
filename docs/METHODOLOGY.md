# Methodology

## What is compared

Two explicit Copilot model IDs, `gpt-6.3-astra` and `gemini-4-neon`, run through the
**same agent harness**: the GitHub Copilot runtime driven by `@github/copilot-sdk`
(pinned in `package.json`). The public post ran each model in its vendor's own
tooling (Codex CLI for Astra, Antigravity for Neon) and vendor APIs/OpenRouter for the
API tasks. This repo does **not** reproduce those harnesses; it answers a different,
narrower question: *how do the two models compare when both run through the same Copilot
harness, with the same prompts, starter files, tools and graders?*

| Aspect | Public post (reported) | This repo |
|---|---|---|
| Agent harness | Codex CLI (Astra), Antigravity `agy` (Neon) | Copilot runtime via Copilot SDK, identical for both |
| API tasks (04, 05, video) | OpenAI Responses API, Gemini API, OpenRouter | Same Copilot session, no tools (`chat` mode) |
| Effort | Astra `medium`; Neon `high` (hard tasks) or `medium` | Both models ran at `medium` (default profile `medium`); optional `published-effort` profile copies the post's per-task settings |
| Fixtures | Author's private fixtures | Original reconstructions (see PROVENANCE.md) |
| Cost | API-equivalent USD | Copilot-reported AI credits (actual) + optional API-equivalent estimate |
| Video/audio | Native MP4 + audio | Native input unsupported via Copilot; shared-derived frames + WAV (see CAPABILITIES.md) |

Numbers from this repo are therefore **not** comparable one-to-one with the post.

## Pairing and isolation

- **Explicit IDs only.** `auto`/router IDs are refused; every ID must be present and
  enabled in the account's live Copilot catalog (`client.listModels()`). No BYOK
  provider is configured. After each session the harness verifies from every
  `assistant.usage` event that the call was served by the requested model, at the
  requested effort, with `isAuto=false`, `isByok=false`, provider `copilot`; the
  `Valid` column in reports shows the outcome.
- **Explicit effort only.** The requested effort must appear in the model's
  `supportedReasoningEfforts`; there is no fallback. (Through Copilot, Neon advertises
  `low/medium/high`; Astra `low/medium/high/xhigh/max`.)
- **Same input per pair.** Both sessions get the byte-identical rendered prompt and a
  fresh copy of the identical starter tree. `results.jsonl` records the SHA-256 of the
  prompt and of the starter tree for every run.
- **Fresh everything.** Each session gets a new workspace in the OS temp dir (outside
  this repo) initialised as a git repo with one root commit, a fresh Copilot runtime
  process, and an isolated `COPILOT_HOME`, so no user MCP servers, skills, custom
  instructions, memories or prior sessions leak in. The session store is disabled.
- **Order.** Pair order alternates by task so neither model always runs first.
  Sessions run sequentially on the same machine.
- **Graders outside the workspace.** Hidden tests, reference solutions and graders stay
  in `tasks/<id>/grader` and `reference`. Grading copies the finished workspace into a
  separate scratch dir before adding hidden tests. Diffs are measured from the root
  commit, so auto-commits by a model do not hide changes.

## Tool permissions

Only workspace tools are exposed: shell (PowerShell/bash), `view`, `glob`, `grep`/`rg`,
`create`, `edit`, `apply_patch`. Always excluded: `web_fetch`, `web_search`, skills,
sub-agents (`task`, `*_agent`; a sub-agent could route work to a different model),
memory. Chat-mode tasks get no tools at all.

A permission handler approves file reads/writes only inside the workspace (and the
runtime's own per-session scratch), rejects shell commands whose working directory or
referenced paths fall outside the workspace, rejects network URLs and package installs,
and rejects every other permission kind (URL, MCP, memory, hooks, extensions). This is a
policy layer over the runtime's permission prompts, not an OS sandbox. Graders exercise
ordinary functional behaviour only.

## Timing

`Wall time` is measured from `session.send()` to `session.idle` (the agent's own work,
including tool execution). Runtime start-up and grading are excluded. Per-task timeouts
abort the session (`status: timeout`).

## Usage and cost: three separate things

1. **Copilot AI credits (actual).** Sum of `copilotUsage.totalNanoAiu / 1e9` over the
   session's model calls, as reported by Copilot per call. `aiCreditsStatus` records
   whether every call reported a figure (`complete`), some did (`partial`) or none did
   (`unavailable`). Also recorded: `session.rpc.usage.getMetrics()` (premium request
   cost, request count).
2. **Token counts.** Per-call `inputTokens`, `outputTokens`, `reasoningTokens`,
   `cacheReadTokens`, `cacheWriteTokens`. A field no call reported is stored as `null`
   and printed as `n/r`; it is never treated as zero. A reported `0` stays `0`.
3. **API-equivalent estimate (optional, derived).** Tokens × the model's list prices as
   published in the Copilot catalog (`billing.tokenPrices`, including the long-context
   tier applied per call). It is an estimate for comparison with the post's
   API-equivalent figures, not a bill.

## Budget guards

Live runs require `--yes` plus explicit `--max-credits-per-run` and
`--max-credits-total`. A session is aborted as soon as its reported credits exceed the
per-run cap (`status: budget-exceeded`); scheduling stops once the total cap is reached
(`skipped-budget`). Each task also has a wall-clock timeout.

## Grading

Each task's grader returns checks grouped as `public` (tests the model could see),
`hidden`, `static`, `browser`, `lint`, `answer`, `preservation`. A run passes when all
checks pass (task-specific rules are noted in the task's grader). `npm run selftest`
validates every grader without model calls: the reference solution must pass and the
untouched starter must fail.

## Known limitations

- One run per pair by default; model behaviour is stochastic. Use `--repeat N`.
- Wall time depends on Copilot service latency at run time and on the host.
- The Copilot system prompt and tool schemas are part of the harness; they differ from
  Codex CLI's and Antigravity's.
- On Windows hosts, Swift runs inside WSL through a `swift.cmd` shim (identical for both
  models); see TOOLCHAINS.md.
