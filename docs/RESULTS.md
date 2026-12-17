# Results

Runs on the maintainer's machine (Windows 11, AMD Ryzen 5 7600, Node 26.13,
`@github/copilot-sdk` 1.0.34 / Copilot runtime 1.0.112). Raw transcripts, diffs and
answers stay private; these tables are generated with `node src/cli.mjs report` and
lightly annotated. Read [METHODOLOGY.md](METHODOLOGY.md) before comparing with the post:
different harness, reconstructed fixtures, single runs.

Column notes: `n/r` = not reported (not zero). Copilot AI credits are service-reported
(`copilotUsage.totalNanoAiu / 1e9`). API-equiv. est. = tokens × Copilot catalog list
prices; an estimate, not a bill. Valid = every call was served by the requested model at
the requested effort, without Auto or BYOK.

## Harness smoke runs (bounded, `low` effort)

| Task | Model | Effort | Result | Wall time | Input tok (cached) | Output tok (reasoning) | Copilot AI credits | API-equiv. est. | Tool calls | Valid |
|---|---|---|---|---|---|---|---|---|---|---|
| 00-smoke | gpt-6.3-astra | low | **PASS** 2/2 | 12.1s | 27,020 (6,084) | 160 (0) | 18.1 | $0.18 | 3 | yes |
| 00-smoke | gemini-4-neon | low | **PASS** 2/2 | 21.2s | 30,712 (16,595) | 453 (89) | 5.2 | $0.052 | 3 | yes |
| 09-mb05-voice-rewrite | gpt-6.3-astra | low | **PASS** 9/9 (static 1/1, answer 3/3, preservation 5/5) | 18.3s | 5,445 (0) | 1,305 (0) | 10.0 | $0.100 | 0 | yes |
| 09-mb05-voice-rewrite | gemini-4-neon | low | **PASS** 9/9 (static 1/1, answer 3/3, preservation 5/5) | 35.0s | 5,360 (0) | 3,021 (1,594) | 6.1 | $0.061 | 0 | yes |

The first Astra smoke attempt failed because the harness's tool allow-list omitted
`apply_patch`, the file-edit tool the Copilot runtime offers GPT models; Astra tried to
apply its patch via `git apply` instead and gave up. That run was discarded as a harness
bug and the allow-list fixed before any benchmark run.

## Full paired benchmark

Two complete paired runs (10 tasks × 2 models each, fresh workspace and Copilot home per
session, identical prompt and starter per pair, alternating order) at bench commit
`21b7aa9`, with user-approved caps of 800 AI credits per session and 5,000 overall.
Every session was **valid**: every model call was served by the requested model at the
requested effort, without Auto routing or BYOK. No session hit a cap or timeout.

| Profile | Model | Passed | Copilot AI credits | Wall time (sum) | Input tok | Output tok |
|---|---|---|---|---|---|---|
| equal-medium | gpt-6.3-astra | 10/10 | 575.4 | 10.5 min | 854,595 | 39,566 |
| equal-medium | gemini-4-neon | 10/10 | 405.4 | 32.7 min | 1,756,222 | 167,537 |
| published-effort | gpt-6.3-astra | 10/10 | 600.0 | 11.0 min | 930,685 | 40,266 |
| published-effort | gemini-4-neon | 10/10 | 581.4 | 61.8 min ¹ | 2,601,920 | 256,634 |

Total reported usage for both runs: 2,162.2 AI credits (980.8 + 1,181.4).

### What the numbers say (and don't)

- **No separation on correctness.** Both models passed every public and hidden check on
  every task in both profiles. On this reconstructed set the graders are a floor, not a
  ranking. Each cell is a single run, so the set can't show reliability differences.
- **Speed:** Astra finished every task 2.0–5.4× faster at equal effort (up to 10× against
  Neon at `high`), using far fewer
  output and reasoning tokens. Neon explored more, with more tool calls and much larger
  cached context.
- **Copilot cost:** at equal medium effort Neon used about 30% fewer credits overall,
  because its per-token price is lower even though it used more tokens. Raising Neon to
  `high` (published-effort) erased most of that gap: 581 vs 600 credits.
- **Long context (08):** Astra answered in about 5s with fewer than 100 output tokens,
  but cost about 96 credits because its input price is higher. Neon took 24–53s and
  32–37 credits. Both answers were correct, including the trap question.
- **Media (04):** Copilot exposes no video/audio input for either model, so 04 ran only
  in its *shared-derived* mode (frames + WAV-derived files on disk). This is not native
  MP4/audio/FPS understanding. See [CAPABILITIES.md](CAPABILITIES.md).
- **Effort:** the published-effort profile maps the post's native settings onto what the
  Copilot SDK accepts. Neon has no `xhigh` in the SDK's supported list, so `high` is the
  ceiling there. The harnesses still differ (Copilot CLI runtime vs the post's native
  tools).
- **Policy denials:** in 05/07 both models tried to look for or launch a system browser,
  `npx`, or paths outside the workspace to self-check UI work. The permission policy
  denied these (1–2 per session) and both models carried on.

¹ Of the published-effort Neon session on 01, 1,029s was a single model call: a gap
between `assistant.turn_start` and its `assistant.usage` with no other events. That is
consistent with a slow or queued service response rather than agent activity; the rest of
the session took about 120s. Its wall time is reported as measured.

### equal-medium (both models at `medium`)

| Task | Model | Effort | Result | Wall time | Input tok (cached) | Output tok (reasoning) | Copilot AI credits | API-equiv. est. | Tool calls | Valid |
|---|---|---|---|---|---|---|---|---|---|---|
| 01-sqlite-queue | gpt-6.3-astra | medium | **PASS** 13/13 (public 2/2, hidden 11/11) | 61.1s | 100,537 (49,282) | 4,097 (109) | 62.1 | $0.62 | 14 | yes |
| 01-sqlite-queue | gemini-4-neon | medium | **PASS** 13/13 (public 2/2, hidden 11/11) | 203.5s | 139,660 (104,913) | 17,347 (9,253) | 38.0 | $0.38 | 15 | yes |
| 02-markdown-search | gemini-4-neon | medium | **PASS** 11/11 (public 2/2, hidden 9/9) | 395.2s | 402,927 (342,533) | 31,550 (15,961) | 70.6 | $0.71 | 20 | yes |
| 02-markdown-search | gpt-6.3-astra | medium | **PASS** 11/11 (public 2/2, hidden 9/9) | 72.6s | 129,553 (72,605) | 4,715 (189) | 70.3 | $0.70 | 13 | yes |
| 03-swift-rust-port | gpt-6.3-astra | medium | **PASS** 17/17 (static 1/1, lint 1/1, public 3/3, hidden 12/12) | 111.5s | 153,050 (96,100) | 8,041 (14) | 85.5 | $0.85 | 11 | yes |
| 03-swift-rust-port | gemini-4-neon | medium | **PASS** 17/17 (static 1/1, lint 1/1, public 3/3, hidden 12/12) | 246.9s | 265,151 (211,977) | 21,575 (8,038) | 51.5 | $0.51 | 24 | yes |
| 04-video-audio-bug | gemini-4-neon | medium | **PASS** 10/10 (answer 10/10) | 89.8s | 134,740 (94,701) | 6,436 (2,183) | 23.1 | $0.23 | 11 | yes |
| 04-video-audio-bug | gpt-6.3-astra | medium | **PASS** 10/10 (answer 10/10) | 28.3s | 41,448 (16,288) | 1,486 (0) | 28.0 | $0.28 | 13 | yes |
| 05-drum-machine | gpt-6.3-astra | medium | **PASS** 22/22 (static 11/11, browser 11/11) | 108.2s | 52,890 (20,800) | 7,379 (178) | 57.8 | $0.58 | 8 | yes |
| 05-drum-machine | gemini-4-neon | medium | **PASS** 22/22 (static 11/11, browser 11/11) | 283.6s | 203,994 (160,304) | 25,266 (8,570) | 53.4 | $0.53 | 8 | yes |
| 06-mb02-bugfix-scheduler | gemini-4-neon | medium | **PASS** 20/20 (public 4/4, hidden 16/16) | 136.6s | 107,111 (82,162) | 12,002 (6,670) | 26.7 | $0.27 | 16 | yes |
| 06-mb02-bugfix-scheduler | gpt-6.3-astra | medium | **PASS** 20/20 (public 4/4, hidden 16/16) | 39.2s | 67,547 (31,017) | 2,261 (0) | 41.2 | $0.41 | 15 | yes |
| 07-mb03-ui-build | gpt-6.3-astra | medium | **PASS** 15/15 (static 10/10, browser 5/5) | 109.9s | 70,034 (32,386) | 7,678 (103) | 64.0 | $0.64 | 9 | yes |
| 07-mb03-ui-build | gemini-4-neon | medium | **PASS** 15/15 (static 10/10, browser 5/5) | 216.1s | 181,389 (143,351) | 21,233 (5,620) | 45.4 | $0.45 | 7 | yes |
| 08-mb04-long-context | gemini-4-neon | medium | **PASS** 6/6 (answer 6/6) | 24.4s | 98,122 (0) | 1,832 (1,785) | 32.2 | $0.32 | 0 | yes |
| 08-mb04-long-context | gpt-6.3-astra | medium | **PASS** 6/6 (answer 6/6) | 4.9s | 95,968 (0) | 45 (0) | 95.5 | $0.95 | 0 | yes |
| 09-mb05-voice-rewrite | gpt-6.3-astra | medium | **PASS** 9/9 (static 1/1, answer 3/3, preservation 5/5) | 17.8s | 5,442 (0) | 1,336 (0) | 10.1 | $0.10 | 0 | yes |
| 09-mb05-voice-rewrite | gemini-4-neon | medium | **PASS** 9/9 (static 1/1, answer 3/3, preservation 5/5) | 63.5s | 5,365 (0) | 7,227 (5,792) | 12.4 | $0.12 | 0 | yes |
| 10-mb06-swift-package | gemini-4-neon | medium | **PASS** 23/23 (static 3/3, build 2/2, public 4/4, hidden 14/14) | 302.0s | 217,763 (168,070) | 23,069 (12,132) | 52.0 | $0.52 | 22 | yes |
| 10-mb06-swift-package | gpt-6.3-astra | medium | **PASS** 23/23 (static 3/3, build 2/2, public 4/4, hidden 14/14) | 73.5s | 138,126 (84,057) | 2,528 (0) | 61.0 | $0.61 | 14 | yes |

### published-effort (closest SDK equivalent of the post's settings)

| Task | Model | Effort | Result | Wall time | Input tok (cached) | Output tok (reasoning) | Copilot AI credits | API-equiv. est. | Tool calls | Valid |
|---|---|---|---|---|---|---|---|---|---|---|
| 01-sqlite-queue | gpt-6.3-astra | medium | **PASS** 13/13 (public 2/2, hidden 11/11) | 63.1s | 105,441 (55,675) | 4,300 (45) | 61.7 | $0.62 | 14 | yes |
| 01-sqlite-queue | gemini-4-neon | high | **PASS** 13/13 (public 2/2, hidden 11/11) | 1148.4s | 299,080 (242,326) | 34,097 (24,509) | 71.8 | $0.72 | 17 | yes |
| 02-markdown-search | gemini-4-neon | high | **PASS** 11/11 (public 2/2, hidden 9/9) | 644.2s | 628,533 (544,074) | 56,749 (34,854) | 118.6 | $1.19 | 19 | yes |
| 02-markdown-search | gpt-6.3-astra | medium | **PASS** 11/11 (public 2/2, hidden 9/9) | 85.0s | 187,657 (112,637) | 5,137 (152) | 87.9 | $0.88 | 21 | yes |
| 03-swift-rust-port | gpt-6.3-astra | medium | **PASS** 17/17 (static 1/1, lint 1/1, public 3/3, hidden 12/12) | 113.2s | 153,659 (96,642) | 8,025 (27) | 85.5 | $0.85 | 12 | yes |
| 03-swift-rust-port | gemini-4-neon | high | **PASS** 17/17 (static 1/1, lint 1/1, public 3/3, hidden 12/12) | 345.0s | 323,537 (261,283) | 32,629 (16,476) | 71.5 | $0.72 | 25 | yes |
| 04-video-audio-bug | gemini-4-neon | medium | **PASS** 10/10 (answer 10/10) | 81.9s | 66,626 (41,192) | 6,249 (2,391) | 17.6 | $0.18 | 10 | yes |
| 04-video-audio-bug | gpt-6.3-astra | medium | **PASS** 10/10 (answer 10/10) | 25.7s | 49,335 (21,526) | 1,224 (0) | 29.8 | $0.30 | 10 | yes |
| 05-drum-machine | gpt-6.3-astra | medium | **PASS** 22/22 (static 11/11, browser 11/11) | 124.7s | 69,907 (32,315) | 8,122 (222) | 65.7 | $0.66 | 9 | yes |
| 05-drum-machine | gemini-4-neon | high | **PASS** 22/22 (static 11/11, browser 11/11) | 502.6s | 249,536 (186,265) | 44,768 (18,359) | 88.9 | $0.89 | 15 | yes |
| 06-mb02-bugfix-scheduler | gemini-4-neon | medium | **PASS** 20/20 (public 4/4, hidden 16/16) | 149.2s | 104,582 (74,495) | 11,363 (6,695) | 27.2 | $0.27 | 16 | yes |
| 06-mb02-bugfix-scheduler | gpt-6.3-astra | medium | **PASS** 20/20 (public 4/4, hidden 16/16) | 37.8s | 66,892 (30,475) | 2,210 (0) | 40.8 | $0.41 | 14 | yes |
| 07-mb03-ui-build | gpt-6.3-astra | medium | **PASS** 15/15 (static 10/10, browser 5/5) | 111.9s | 63,820 (26,466) | 7,241 (230) | 61.7 | $0.62 | 10 | yes |
| 07-mb03-ui-build | gemini-4-neon | high | **PASS** 15/15 (static 10/10, browser 5/5) | 410.5s | 569,090 (494,027) | 37,520 (10,806) | 86.2 | $0.86 | 20 | yes |
| 08-mb04-long-context | gemini-4-neon | high | **PASS** 6/6 (answer 6/6) | 53.1s | 98,124 (0) | 4,820 (4,773) | 36.7 | $0.37 | 0 | yes |
| 08-mb04-long-context | gpt-6.3-astra | high | **PASS** 6/6 (answer 6/6) | 5.3s | 95,968 (0) | 83 (36) | 95.6 | $0.96 | 0 | yes |
| 09-mb05-voice-rewrite | gpt-6.3-astra | medium | **PASS** 9/9 (static 1/1, answer 3/3, preservation 5/5) | 18.1s | 5,447 (0) | 1,325 (0) | 10.1 | $0.10 | 0 | yes |
| 09-mb05-voice-rewrite | gemini-4-neon | medium | **PASS** 9/9 (static 1/1, answer 3/3, preservation 5/5) | 65.9s | 5,364 (0) | 6,742 (5,284) | 11.7 | $0.12 | 0 | yes |
| 10-mb06-swift-package | gemini-4-neon | medium | **PASS** 23/23 (static 3/3, build 2/2, public 4/4, hidden 14/14) | 309.7s | 257,448 (205,816) | 21,697 (11,971) | 51.1 | $0.51 | 24 | yes |
| 10-mb06-swift-package | gpt-6.3-astra | medium | **PASS** 23/23 (static 3/3, build 2/2, public 4/4, hidden 14/14) | 75.5s | 132,559 (77,420) | 2,599 (0) | 61.1 | $0.61 | 14 | yes |
