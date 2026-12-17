# Benchmark report: GPT-6.3 Astra vs Gemini 4 Neon via the GitHub Copilot SDK

> **Scope.** Two models, ten tasks, two runs with different effort settings, **one run per cell**.
> Tasks are original fixtures ([PROVENANCE](PROVENANCE.md)). All figures come from
> `results.jsonl` of the two runs below. Per-session detail is in [RESULTS](RESULTS.md).

> **The two runs**
>
> | Run | Role | Effort per task |
> |---|---|---|
> | **Both at `medium`** | Main comparison | `medium` for both models on every task |
> | **Per-task settings** | Secondary | Each task and model ran at a single level, either `medium` or `high`; see the [settings key](#settings-key) |
>
> "Per-task settings" is a name for the second run, **not an effort level**: each model only accepts its own
> levels (`low`/`medium`/`high`, plus `xhigh`/`max` for Astra). In the code and raw data the run is called
> `published-effort`; that is only the runner's profile ID. Likewise `equal-medium` is only the runner's ID for the first run.
>
> **Same name, not same effort.** `medium` is defined separately by each model provider, so the shared
> label does not imply equal reasoning, compute, token use or cost. Measured at `medium` across all ten tasks,
> Astra reported **593** reasoning tokens in total and Neon **76,004**.

## At a glance

| | GPT-6.3 Astra | Gemini 4 Neon |
|---|:---:|:---:|
| Tasks passed (both runs) | ✅ 20 / 20 | ✅ 20 / 20 |
| Valid sessions (exact model + effort, no Auto/BYOK) | 20 / 20 | 20 / 20 |
| Faster on — both runs | **10 of 10 tasks** | 0 of 10 tasks |
| Used fewer Copilot credits on — both at `medium` | 2 of 10 tasks | **8 of 10 tasks** |
| Used fewer Copilot credits on — per-task settings | 5 of 10 tasks | 5 of 10 tasks |
| Native video / audio input via Copilot | ❌ not offered | ❌ not offered |

Read each row as "[model] was faster on / used fewer Copilot credits on X of 10 tasks than the other
model". These rows **count tasks**, not credits. Neither model used zero credits on any task. A 5–5 count can still
come with different totals, because the tasks one model wins can cost more than the ones the other wins.

**Total Copilot AI credits** (difference = Neon − Astra, with Astra as the baseline)

| Run | Astra | Neon | Difference | Difference (%) |
|---|---:|---:|---:|---:|
| Both at `medium` (main) | 575.4 | 405.4 | −170.0 | −29.5% |
| Per-task settings | 600.0 | 581.4 | −18.6 | −3.1% |

**Takeaways**

| # | Finding | Confidence |
|---|---|---|
| 1 | No correctness gap on this task set: every public and hidden check passed for both models | Medium: single run, the graders act as a floor |
| 2 | Astra is consistently faster (median 3.4× with both at `medium`) | High for this setup |
| 3 | Neon is cheaper with both at `medium`; raising Neon to `high` on five tasks brings total credits close to Astra's | Medium: cost depends on run-to-run token variance |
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

### Settings key

Efforts below are as recorded on every model call in the run data, not just as requested.

| Task | Both at `medium`: Astra · Neon | Per-task: Astra | Per-task: Neon |
|---|:---:|:---:|:---:|
| **01** SQLite queue | medium · medium | medium | **high** |
| **02** Markdown search | medium · medium | medium | **high** |
| **03** Swift-to-Rust port | medium · medium | medium | **high** |
| **04** Video+audio bug | medium · medium | medium | medium |
| **05** Drum machine | medium · medium | medium | **high** |
| **06** Scheduler bugfix | medium · medium | medium | medium |
| **07** Pricing UI | medium · medium | medium | **high** |
| **08** Long-context Q&A | medium · medium | **high** | **high** |
| **09** Voice rewrite | medium · medium | medium | medium |
| **10** Swift 6 package | medium · medium | medium | medium |

## Run totals

| Run | Model | Passed | Copilot credits | Wall time (sum) | Tool calls | Output tokens |
|---|---|:---:|---:|---:|---:|---:|
| Both at `medium` (main) | Astra | 10/10 | 575.4 | 10m 27s | 97 | 39,566 |
| Both at `medium` (main) | Neon | 10/10 | 405.4 | 32m 42s | 123 | 167,537 |
| Per-task settings | Astra | 10/10 | 600.0 | 11m 00s | 104 | 40,266 |
| Per-task settings | Neon | 10/10 | 581.4 | 61m 51s | 146 | 256,634 |

```mermaid
xychart-beta
  title "Total Copilot AI credits per model and run"
  x-axis ["Astra · both medium", "Neon · both medium", "Astra · per-task", "Neon · per-task"]
  y-axis "AI credits" 0 --> 700
  bar [575.4, 405.4, 600.0, 581.4]
```

```mermaid
xychart-beta
  title "Total wall time in minutes per model and run"
  x-axis ["Astra · both medium", "Neon · both medium", "Astra · per-task", "Neon · per-task"]
  y-axis "minutes" 0 --> 70
  bar [10.4, 32.7, 11.0, 61.8]
```

Total spent across both runs: **2,162.2 AI credits**.

## Main comparison: both at `medium`

Every task passed for both models, so the comparison is speed and cost. Bars are scaled to the longest value in each chart.

### Wall time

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

### Copilot AI credits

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

### Neon relative to Astra (both at `medium`)

Ratio above 1 means Neon used more; below 1 means Neon used less.

```mermaid
xychart-beta
  title "Neon / Astra ratio by task (both at medium)"
  x-axis ["10", "01", "02", "03", "04", "05", "06", "07", "08", "09"]
  y-axis "ratio" 0 --> 6
  bar [4.11, 3.33, 5.44, 2.21, 3.17, 2.62, 3.48, 1.97, 4.98, 3.57]
  line [0.85, 0.61, 1.00, 0.60, 0.83, 0.92, 0.65, 0.71, 0.34, 1.23]
```

Bars = wall-time ratio · line = credit ratio.

| Task | Time ratio | Credit ratio | Output-token ratio | Score (A / N) |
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

### Where the tokens go (both at `medium`)

| Task | Astra input (cached) | Neon input (cached) | Astra output (reasoning) | Neon output (reasoning) |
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

Input includes cached tokens. Credits are Copilot-reported (`totalNanoAiu / 1e9`); separate API-list-price estimates are in [RESULTS](RESULTS.md).

## Secondary: per-task settings

Each task and model ran at one level, either `medium` or `high` (see the [settings key](#settings-key)): mainly Neon at `high` on the harder tasks, and both models at `high` on long-context Q&A. The main comparison above keeps the same setting name for both models on every task.

### Wall time

| Task | Model | Time | |
|---|---|---:|---|
| **10** Swift 6 package | Astra | 1m 16s | `█` |
| | Neon | 5m 10s | `█████` |
| **01** SQLite queue | Astra | 1m 03s | `█` |
| | Neon | 19m 08s | `████████████████████` |
| **02** Markdown search | Astra | 1m 25s | `█` |
| | Neon | 10m 44s | `███████████` |
| **03** Swift-to-Rust port | Astra | 1m 53s | `██` |
| | Neon | 5m 45s | `██████` |
| **04** Video+audio bug | Astra | 25.7s | `█` |
| | Neon | 1m 22s | `█` |
| **05** Drum machine | Astra | 2m 05s | `██` |
| | Neon | 8m 23s | `█████████` |
| **06** Scheduler bugfix | Astra | 37.8s | `█` |
| | Neon | 2m 29s | `███` |
| **07** Pricing UI | Astra | 1m 52s | `██` |
| | Neon | 6m 51s | `███████` |
| **08** Long-context Q&A | Astra | 5.3s | `█` |
| | Neon | 53.1s | `█` |
| **09** Voice rewrite | Astra | 18.1s | `█` |
| | Neon | 1m 06s | `█` |

### Copilot AI credits

| Task | Model | Credits | |
|---|---|---:|---|
| **10** Swift 6 package | Astra | 61.1 | `██████████` |
| | Neon | 51.1 | `█████████` |
| **01** SQLite queue | Astra | 61.7 | `██████████` |
| | Neon | 71.8 | `████████████` |
| **02** Markdown search | Astra | 87.9 | `███████████████` |
| | Neon | 118.6 | `████████████████████` |
| **03** Swift-to-Rust port | Astra | 85.5 | `██████████████` |
| | Neon | 71.5 | `████████████` |
| **04** Video+audio bug | Astra | 29.8 | `█████` |
| | Neon | 17.6 | `███` |
| **05** Drum machine | Astra | 65.7 | `███████████` |
| | Neon | 88.9 | `███████████████` |
| **06** Scheduler bugfix | Astra | 40.8 | `███████` |
| | Neon | 27.2 | `█████` |
| **07** Pricing UI | Astra | 61.7 | `██████████` |
| | Neon | 86.2 | `███████████████` |
| **08** Long-context Q&A | Astra | 95.6 | `████████████████` |
| | Neon | 36.7 | `██████` |
| **09** Voice rewrite | Astra | 10.1 | `██` |
| | Neon | 11.7 | `██` |

> ⚠️ Neon on **01** includes one model call that took ~17 minutes (1,029 s from `turn_start` to `usage`, no other events), which points to a slow service response rather than agent work. It is reported as measured.

## Capability and validity notes

| Topic | Status | Effect on this report |
|---|---|---|
| Native video / audio input | ❌ Copilot model catalog lists images + PDF only, for both models | Task 04 ran in **shared-derived** mode (frames + WAV-derived data on disk), not native MP4/audio/FPS |
| Neon `xhigh` effort | ❌ not in the SDK's supported efforts | The per-task settings run caps Neon at `high` |
| Harness | Copilot runtime with its own system prompt and tools | Results reflect Copilot's agent harness, not each vendor's native tooling |
| Task fixtures | Original fixtures, one per task | Conclusions apply to this task set only |
| Repetitions | 1 run per cell | No variance estimate; differences under about 1.5× may be noise |
| Model / effort verification | ✅ every call matched, no Auto, no BYOK | All 40 sessions counted |
| Policy denials | 1–2 per session in 05 / 07 (browser or `npx` probes outside the workspace) | Both models continued and passed |

## Reproduce

```powershell
npm ci
node src/cli.mjs preflight
node src/cli.mjs run --yes --profile equal-medium --max-credits-per-run 800 --max-credits-total 5000
node src/cli.mjs report runs\<run-id>
```

See [METHODOLOGY](METHODOLOGY.md), [CAPABILITIES](CAPABILITIES.md) and [TOOLCHAINS](TOOLCHAINS.md).
