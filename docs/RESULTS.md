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

Not yet run. It requires an explicit per-run and total AI-credit cap
(`--max-credits-per-run`, `--max-credits-total`).
