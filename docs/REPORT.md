# Benchmark report: GPT-6.3 Astra vs Gemini 4 Neon via the GitHub Copilot SDK

> **Scope.** Two models, ten tasks, one run in which both models used the `medium` effort setting,
> **one run per task and model**. Tasks are original fixtures ([PROVENANCE](PROVENANCE.md)). All figures come
> from `results.jsonl` of that run. Per-session detail is in [RESULTS](RESULTS.md).

> **Both models ran at `medium`.** Each provider defines its own `medium`, so the shared name does not imply
> the same amount of reasoning, compute, token use or cost. Measured at `medium` across all ten tasks,
> Astra reported **593** reasoning tokens in total and Neon **76,004**.

## At a glance

All rows: both models at their provider's `medium` setting, 10 tasks, one run each.

| Measure | GPT-6.3 Astra | Gemini 4 Neon |
|---|:---:|:---:|
| Tasks passed | ✅ 10 of 10 | ✅ 10 of 10 |
| Tasks where it finished faster | **10 of 10** | 0 of 10 |
| Tasks where it used fewer Copilot credits | 2 of 10 | **8 of 10** |
| Total Copilot AI credits (10 tasks) | 575.4 | **405.4** (−29.5%) |
| Wall time, sum of 10 task sessions | **10m 27s** | 32m 42s |
| Wall time per task, mean (range) | **1m 03s** (4.9s – 1m 51s) | 3m 16s (24.4s – 6m 35s) |
| Input tokens, sum of 10 tasks | 854,595 | 1,756,222 |
| ↳ of which cached input | 402,535 | 1,308,011 |
| Output tokens, sum of 10 tasks | 39,566 | 167,537 |
| ↳ of which reasoning | 593 | 76,004 |
| Native video / audio input via Copilot | ❌ not offered | ❌ not offered |

Cached input is counted within input tokens, and reasoning within output tokens. Evidence: on every one of the
20 sessions, Copilot credits match the catalog prices applied to uncached input, cached input, cache writes and
output, with no separate charge for reasoning (within 0.005 credits). Astra's input also includes 196,766
cache-write tokens; Neon reported none.

> **Limitation.** The tasks were short: each session took between 4.9 s and 6m 35s. Both models passed every
> hidden check on every task, so this task set does not separate the two models on correctness.

**Takeaways**

| # | Finding | Confidence |
|---|---|---|
| 1 | No correctness gap on this task set: every public and hidden check passed for both models | Medium: single run, the graders act as a floor |
| 2 | Astra is consistently faster (median 3.4× with both at `medium`) | High for this setup |
| 3 | Neon used fewer credits in total (−29.5%) despite using more tokens, because its per-token price is lower | Medium: cost depends on run-to-run token variance |
| 4 | Long-context Q&A is Astra's most expensive task relative to Neon (higher input price) | Medium |

## How it was run

```mermaid
flowchart LR
  T["Task fixture<br/>(prompt + starter)"] --> W1["Fresh workspace A"]
  T --> W2["Fresh workspace B"]
  W1 --> S1["Copilot SDK session<br/>gpt-6.3-astra"]
  W2 --> S2["Copilot SDK session<br/>gemini-4-neon"]
  S1 --> G["External grader<br/>public + hidden checks"]
  S2 --> G
  S1 -. usage events .-> U["Usage meter<br/>credits · tokens · model/effort check"]
  S2 -. usage events .-> U
  G --> R["results.jsonl<br/>(private)"]
  U --> R
  R --> MD["Reports"]
```

| Setting | Value |
|---|---|
| Harness | `@github/copilot-sdk` 1.0.34 (runtime 1.0.112), Windows 11 |
| Pairing | Same prompt + starter hash per pair, alternating order, isolated Copilot home |
| Tools | Workspace-confined read/write/shell; web, sub-agents, memory and installs disabled |
| Caps (user-approved) | 800 AI credits per session · 5,000 total. None were hit |
| Bench revision | `21b7aa9` |

## Run totals

| Model | Tasks passed | Copilot AI credits | Wall time, sum of 10 sessions | Tool calls | Output tokens |
|---|:---:|---:|---:|---:|---:|
| Astra | 10 of 10 | 575.4 | 10m 27s | 97 | 39,566 |
| Neon | 10 of 10 | 405.4 | 32m 42s | 123 | 167,537 |
| **Both models** | | **980.8** | 43m 09s | 220 | 207,103 |

```mermaid
xychart-beta
  title "Total Copilot AI credits per model"
  x-axis ["Astra", "Neon"]
  y-axis "AI credits" 0 --> 700
  bar [575.4, 405.4]
```

```mermaid
xychart-beta
  title "Wall time in minutes, sum of 10 task sessions"
  x-axis ["Astra", "Neon"]
  y-axis "minutes" 0 --> 40
  bar [10.4, 32.7]
```

## Per-task results

### Wall time (bar length relative to the longest time)

| Task | Model | Time | |
|---|---|---:|---|
| **10** Swift 6 package | Astra | 1m 14s | `████` |
| | Neon | 5m 02s | `███████████████` |
| **01** SQLite queue | Astra | 1m 01s | `███` |
| | Neon | 3m 24s | `██████████` |
| **02** Markdown search | Astra | 1m 13s | `████` |
| | Neon | 6m 35s | `████████████████████` |
| **03** Swift-to-Rust port | Astra | 1m 52s | `██████` |
| | Neon | 4m 07s | `████████████` |
| **04** Video+audio bug | Astra | 28.3s | `█` |
| | Neon | 1m 30s | `█████` |
| **05** Drum machine | Astra | 1m 48s | `█████` |
| | Neon | 4m 44s | `██████████████` |
| **06** Scheduler bugfix | Astra | 39.2s | `██` |
| | Neon | 2m 17s | `███████` |
| **07** Pricing UI | Astra | 1m 50s | `██████` |
| | Neon | 3m 36s | `███████████` |
| **08** Long-context Q&A | Astra | 4.9s | `█` |
| | Neon | 24.4s | `█` |
| **09** Voice rewrite | Astra | 17.8s | `█` |
| | Neon | 1m 04s | `███` |

### Copilot AI credits (bar length relative to the highest credit count)

| Task | Model | Credits | |
|---|---|---:|---|
| **10** Swift 6 package | Astra | 61.0 | `█████████████` |
| | Neon | 52.0 | `███████████` |
| **01** SQLite queue | Astra | 62.1 | `█████████████` |
| | Neon | 38.0 | `████████` |
| **02** Markdown search | Astra | 70.3 | `███████████████` |
| | Neon | 70.6 | `███████████████` |
| **03** Swift-to-Rust port | Astra | 85.5 | `██████████████████` |
| | Neon | 51.5 | `███████████` |
| **04** Video+audio bug | Astra | 28.0 | `██████` |
| | Neon | 23.1 | `█████` |
| **05** Drum machine | Astra | 57.8 | `████████████` |
| | Neon | 53.4 | `███████████` |
| **06** Scheduler bugfix | Astra | 41.2 | `█████████` |
| | Neon | 26.7 | `██████` |
| **07** Pricing UI | Astra | 64.0 | `█████████████` |
| | Neon | 45.4 | `██████████` |
| **08** Long-context Q&A | Astra | 95.5 | `████████████████████` |
| | Neon | 32.2 | `███████` |
| **09** Voice rewrite | Astra | 10.1 | `██` |
| | Neon | 12.4 | `███` |

### Neon ÷ Astra by task (1.0× = same as Astra; above 1.0× = Neon used more)

```mermaid
xychart-beta
  title "Neon ÷ Astra: bars = wall time, line = credits"
  x-axis ["10", "01", "02", "03", "04", "05", "06", "07", "08", "09"]
  y-axis "ratio" 0 --> 6
  bar [4.11, 3.33, 5.44, 2.21, 3.17, 2.62, 3.48, 1.97, 4.98, 3.57]
  line [0.85, 0.61, 1.00, 0.60, 0.83, 0.92, 0.65, 0.71, 0.34, 1.23]
```

| Task | Wall time, Neon ÷ Astra | Credits, Neon ÷ Astra | Output tokens, Neon ÷ Astra | Checks passed (Astra · Neon) |
|---|---:|---:|---:|:---:|
| **10** Swift 6 package | 4.1× | 0.85× | 9.1× | 23/23 · 23/23 |
| **01** SQLite queue | 3.3× | 0.61× | 4.2× | 13/13 · 13/13 |
| **02** Markdown search | 5.4× | 1.00× | 6.7× | 11/11 · 11/11 |
| **03** Swift-to-Rust port | 2.2× | 0.60× | 2.7× | 17/17 · 17/17 |
| **04** Video+audio bug | 3.2× | 0.83× | 4.3× | 10/10 · 10/10 |
| **05** Drum machine | 2.6× | 0.92× | 3.4× | 22/22 · 22/22 |
| **06** Scheduler bugfix | 3.5× | 0.65× | 5.3× | 20/20 · 20/20 |
| **07** Pricing UI | 2.0× | 0.71× | 2.8× | 15/15 · 15/15 |
| **08** Long-context Q&A | 5.0× | 0.34× | 40.7× | 6/6 · 6/6 |
| **09** Voice rewrite | 3.6× | 1.23× | 5.4× | 9/9 · 9/9 |

### Tokens per task

| Task | Astra input tokens (of which cached) | Neon input tokens (of which cached) | Astra output tokens (of which reasoning) | Neon output tokens (of which reasoning) |
|---|---:|---:|---:|---:|
| **10** Swift 6 package | 138k (84.1k) | 218k (168k) | 2.5k (0) | 23.1k (12.1k) |
| **01** SQLite queue | 101k (49.3k) | 140k (105k) | 4.1k (109) | 17.3k (9.3k) |
| **02** Markdown search | 130k (72.6k) | 403k (343k) | 4.7k (189) | 31.6k (16.0k) |
| **03** Swift-to-Rust port | 153k (96.1k) | 265k (212k) | 8.0k (14) | 21.6k (8.0k) |
| **04** Video+audio bug | 41.4k (16.3k) | 135k (94.7k) | 1.5k (0) | 6.4k (2.2k) |
| **05** Drum machine | 52.9k (20.8k) | 204k (160k) | 7.4k (178) | 25.3k (8.6k) |
| **06** Scheduler bugfix | 67.5k (31.0k) | 107k (82.2k) | 2.3k (0) | 12.0k (6.7k) |
| **07** Pricing UI | 70.0k (32.4k) | 181k (143k) | 7.7k (103) | 21.2k (5.6k) |
| **08** Long-context Q&A | 96.0k (0) | 98.1k (0) | 45 (0) | 1.8k (1.8k) |
| **09** Voice rewrite | 5.4k (0) | 5.4k (0) | 1.3k (0) | 7.2k (5.8k) |

API-list-price estimates per session: [RESULTS](RESULTS.md).

## Capability and validity notes

| Topic | Status | Effect on this report |
|---|---|---|
| Native video / audio input | ❌ Copilot model catalog lists images + PDF only, for both models | Task 04 ran in **shared-derived** mode (frames + WAV-derived data on disk), not native MP4/audio/FPS |
| Harness | Copilot runtime with its own system prompt and tools | Results reflect Copilot's agent harness, not each vendor's native tooling |
| Task fixtures | Original fixtures, one per task | Conclusions apply to this task set only |
| Repetitions | 1 run per task and model | No variance estimate; differences under about 1.5× may be noise |
| Model / effort verification | ✅ every call matched, no Auto, no BYOK | All 20 sessions counted |
| Policy denials | 1–2 per session in 05 / 07 (browser or `npx` probes outside the workspace) | Both models continued and passed |

## Reproduce

```powershell
npm ci
node src/cli.mjs preflight
node src/cli.mjs run --yes --profile medium --max-credits-per-run 800 --max-credits-total 5000
node src/cli.mjs report runs\<run-id>
```

See [METHODOLOGY](METHODOLOGY.md), [CAPABILITIES](CAPABILITIES.md) and [TOOLCHAINS](TOOLCHAINS.md).
