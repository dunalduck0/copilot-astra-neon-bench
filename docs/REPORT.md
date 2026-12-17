# Benchmark report: GPT-6.3 Astra vs Gemini 4 Neon via the GitHub Copilot SDK

> **Scope.** Two models, ten reconstructed tasks, two runs with different effort settings, **one run per cell**.
> Tasks are original reconstructions of publicly described work, not the blog post's fixtures
> ([PROVENANCE](PROVENANCE.md)). Benchmark figures come from `results.jsonl` of the two runs
> below; figures in the blog-comparison section labelled "Blog" are quoted from the original
> post. Per-session detail is in [RESULTS](RESULTS.md).

> **The two runs**
>
> | Run | Role | Effort per task |
> |---|---|---|
> | **Equal effort** (both models at `medium`) | Main comparison | `medium` for both models on every task |
> | **Blog-inspired settings** (medium/high by task) | Secondary | Each model at the effort the blog post used for that test; see the [settings key](#settings-key) |
>
> "Blog-inspired settings" is my label for the second run. It is **not an effort level**: each model only
> accepts its own levels (`low`/`medium`/`high`, plus `xhigh`/`max` for Astra). In the code and raw data the
> run is called `published-effort`; that is only the runner's profile ID. It is not an exact recreation of the
> blog either, because the harness, fixtures and graders differ.

## At a glance

| | GPT-6.3 Astra | Gemini 4 Neon |
|---|:---:|:---:|
| Tasks passed (both runs) | ✅ 20 / 20 | ✅ 20 / 20 |
| Valid sessions (exact model + effort, no Auto/BYOK) | 20 / 20 | 20 / 20 |
| Faster on | **10 / 10 tasks** (both runs) | 0 / 10 |
| Fewer Copilot credits — **equal effort (main)** | 2 / 10 tasks | **8 / 10 tasks** |
| Fewer Copilot credits — blog-inspired settings | 5 / 10 tasks | 5 / 10 tasks |
| Native video / audio input via Copilot | ❌ not offered | ❌ not offered |

**Takeaways**

| # | Finding | Confidence |
|---|---|---|
| 1 | No correctness gap on this task set: every public and hidden check passed for both models | Medium: single run, the graders act as a floor |
| 2 | Astra is consistently faster (median 3.4× at equal effort) | High for this setup |
| 3 | Neon is cheaper at equal effort; with blog-inspired settings the per-task cost winners match the blog on all 6 priced tasks | Medium: cost depends on run-to-run token variance |
| 4 | The only clear reversals vs the blog are Swift-to-Rust speed, search runtime and port code size | Low: single runs on reconstructed fixtures |
| 5 | Long-context Q&A is Astra's most expensive task relative to Neon (higher input price) | Medium |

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

| Task | Equal effort: Astra · Neon | Blog-inspired: Astra | Blog-inspired: Neon |
|---|:---:|:---:|:---:|
| **01** SQLite queue | medium · medium | medium | **high** |
| **02** Markdown search | medium · medium | medium | **high** |
| **03** Swift-to-Rust port | medium · medium | medium | **high** |
| **04** Video+audio bug | medium · medium | medium | medium |
| **05** Drum machine | medium · medium | medium | **high** |
| **06** Scheduler bugfix | medium · medium | medium | medium ¹ |
| **07** Pricing UI | medium · medium | medium | **high** |
| **08** Long-context Q&A | medium · medium | **high** | **high** |
| **09** Voice rewrite | medium · medium | medium | medium |
| **10** Swift 6 package | medium · medium | medium | medium |

¹ The blog reported test 6 at both `medium` and `high` for Neon; this run used `medium`.

## Run totals

| Run | Model | Passed | Copilot credits | Wall time (sum) | Tool calls | Output tokens |
|---|---|:---:|---:|---:|---:|---:|
| Equal effort (main) | Astra | 10/10 | 575.5 | 10m 27s | 97 | 39,566 |
| Equal effort (main) | Neon | 10/10 | 405.3 | 32m 42s | 123 | 167,537 |
| Blog-inspired | Astra | 10/10 | 599.9 | 11m 00s | 104 | 40,266 |
| Blog-inspired | Neon | 10/10 | 581.3 | 61m 51s | 146 | 256,634 |

```mermaid
xychart-beta
  title "Total Copilot AI credits per model and run"
  x-axis ["Astra · equal", "Neon · equal", "Astra · blog-insp.", "Neon · blog-insp."]
  y-axis "AI credits" 0 --> 700
  bar [575.5, 405.3, 599.9, 581.3]
```

```mermaid
xychart-beta
  title "Total wall time in minutes per model and run"
  x-axis ["Astra · equal", "Neon · equal", "Astra · blog-insp.", "Neon · blog-insp."]
  y-axis "minutes" 0 --> 70
  bar [10.4, 32.7, 11.0, 61.8]
```

Total spent across both runs: **2162.0 AI credits**.

## Main comparison: equal effort (both models at `medium`)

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

### Neon relative to Astra (equal effort)

Ratio above 1 means Neon used more; below 1 means Neon used less.

```mermaid
xychart-beta
  title "Neon / Astra ratio by task (equal effort)"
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

### Where the tokens go (equal effort)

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

## Secondary: blog-inspired settings (medium/high by task)

Each model at the effort the blog used for that test (see the [settings key](#settings-key)), mainly Neon at `high` on the hard tasks. This run exists to compare with the post; use the equal-effort run for a like-for-like comparison.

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

### Compared with the original post

Source: Flavio Copes, [*GPT-6.3 Astra vs Gemini 4 Neon*](https://flaviocopes.com/gpt-6-3-astra-vs-gemini-4-neon/) (updated Dec 13, 2026), mainly its
[10-test scoreboard](https://flaviocopes.com/gpt-6-3-astra-vs-gemini-4-neon/#the-full-10-test-scoreboard). Blog figures below are quoted from that page.
My figures come from the **blog-inspired settings** run, which uses the post's effort per test
(see the [settings key](#settings-key)).

#### Short answer: mostly the same direction, not opposite

| Question | Blog (native tools) | This repo (blog-inspired settings) | Verdict |
|---|---|---|---|
| Who is faster? | Astra on 9 / 10 | Astra on 10 / 10 | ✅ agrees, except the Swift-to-Rust port |
| Who is cheaper, on the 6 tasks the blog priced? | Astra 4, Neon 2 | Astra 4, Neon 2 (same tasks) | ✅ agrees on all 6 |
| How big is Astra's cost advantage? | Up to 4.1× (search) | Up to 1.4× | ⚠️ smaller here, see [why](#why-astra-looks-more-expensive-here) |
| Thinking tokens | Astra 57–576 · Neon 7.8k–47k | Astra 0–230 · Neon 2.4k–35k | ✅ same pattern |
| Hidden-test correctness | Tie, except Neon 4/5 browser on the UI | Tie 20/20 | ➖ no separation in either |
| Neon cheaper overall? | No | **Only at equal `medium`** (8 / 10 tasks) | ⚠️ a different setting, not a reversal |

The "opposite" impression comes from the **equal-effort** run, a setting the blog never used:
dropping Neon from `high` to `medium` cuts its tokens enough that it wins on cost. At the
blog's own settings, cost winners match task by task.

#### Task by task (blog-inspired settings vs blog)

Ratios are Neon ÷ Astra: above 1 means Neon was slower or costlier.

| Blog test → repo task | Blog time ratio | Mine | Blog cost ratio | Mine | Direction |
|---|---:|---:|---:|---:|---|
| 1 SQLite queue → **01** | 2.1× | 1.9× ¹ | 1.38× | 1.16× | ✅ same |
| 2 Markdown search → **02** | 5.4× | 7.6× | 4.15× | 1.35× | ✅ same, smaller cost gap |
| 3 Swift → Rust port → **03** | **0.9×** (Neon faster) | **3.0×** (Astra faster) | 0.72× | 0.84× | ⚠️ speed reversed · cost same |
| 4 Video + audio bug → **04** | not comparable | 3.2× | not comparable | 0.59× | ➖ different input mode ² |
| 5 Drum machine → **05** | 1.8× | 4.0× | 1.22× | 1.35× | ✅ same |
| 6 JS bug fix → **06** | 2.6× (Neon `medium`) | 3.9× | not priced | 0.67× | ✅ speed same |
| 7 Cost UI → **07** | 2.1× | 3.7× | not priced | 1.40× | ✅ speed same |
| 8 Swift 6 package → **10** | 2.1× | 4.1× | not priced | 0.84× | ✅ speed same |
| 9 110k-token search → **08** | 9.7× | 9.9× | 0.46× | 0.38× | ✅ same |
| 10 Blog rewrite → **09** | 3.5× | 3.6× | 1.59× | 1.17× | ✅ same |

¹ Excludes a single 1,029 s service-side wait. Including it, the ratio is 18.2×.
² The blog sent an MP4 natively. Neon at the default 1 FPS missed the flash, and passed at `fps: 5`. Copilot offers no
video or audio input, so task 04 here is a frame + WAV-derived reconstruction, and its result says nothing about native video.

#### Secondary observations

| Observation | Blog | This repo | Note |
|---|---|---|---|
| Search code size (Astra vs Neon) | 207 vs 1,189 lines | 154 vs 740 lines | ✅ Neon ~5× larger in both |
| Drum machine file size | 20 KB vs 70 KB | 19.1 KB vs 48.4 KB | ✅ Neon larger in both |
| Swift-package diff (+ lines) | +86 vs +207 | +87 vs +300 | ✅ Astra smaller in both |
| Port diff (+ lines) | Astra +896 vs Neon +531 | Astra +666 vs Neon +1,284 | ⚠️ reversed |
| Search **runtime**, 200 unique queries | **Neon** 3.75 ms vs 6.39 ms | **Astra** 3.3 ms vs 6.4 ms | ⚠️ reversed · single timing, different corpus |
| Search runtime, repeated queries | **Astra** 1.55 ms (query cache) | **Neon** 7.8 ms vs 13.3 ms | ⚠️ reversed · no query-cache speedup visible for Astra in this run |
| UI browser checks | Astra 5/5 · Neon 4/5 (dark-mode bug) | 5/5 · 5/5 | ➖ different fixture and checks |

Build time (how long the agent took) and runtime (how fast the code it wrote runs) are separate
axes. The runtime reversals come from one measurement each on a reconstructed corpus, so read them as
"no consistent winner" rather than a firm result.

#### Why Astra looks more expensive here

| Factor | Blog (Codex CLI / Antigravity) | This repo (Copilot runtime) | Effect |
|---|---|---|---|
| Astra cached share of input | 94–97 % (tests 1, 2, 3, 5) | **41–63 %** | Astra pays more full-price input |
| Astra cache-write tokens | not reported | 8k–20k per agent task, priced at $10/M | Adds cost the blog may not show |
| Share of Astra's cost from input | — | 51–84 % on agent tasks | Input price (2.7× Neon's) dominates |
| Neon cached share | 87–95 % | 62–87 % | Smaller change |
| Fixed agent overhead | Native harness prompts | ~13k-token Copilot system + tool prompt per call | Raises the floor for both models |

Copilot AI credits matched the token × list-price estimate to within 0.005¢ in all 40 sessions, so
"credits" here behave like API-list cents. Absolute dollar amounts are therefore comparable in
**kind** with the blog's API-equivalent costs, but not in **size**: harness, prompts, caching and
fixtures all differ.

#### What is not comparable

| Item | Reason |
|---|---|
| Absolute times and costs | Different harness, machine, network and reconstructed fixtures |
| Task 04 (video) | No native video or audio via Copilot; a derived-media reconstruction only |
| Hidden-test scores | Check counts mirror the post (for example 11 hidden + 2 public on 01), but the checks themselves are original reconstructions |
| Neon `xhigh` | Not offered by the SDK; the blog didn't use it in the scoreboard either |
| Variance | Both sources report one run per cell |

## Capability and validity notes

| Topic | Status | Effect on this report |
|---|---|---|
| Native video / audio input | ❌ Copilot model catalog lists images + PDF only, for both models | Task 04 ran in **shared-derived** mode (frames + WAV-derived data on disk), not native MP4/audio/FPS |
| Neon `xhigh` effort | ❌ not in the SDK's supported efforts | The blog-inspired run caps Neon at `high` |
| Harness | Copilot runtime, not the post's native CLIs | Tooling and system prompts differ from the original post |
| Task fixtures | Original reconstructions | Not comparable number-for-number with the post |
| Repetitions | 1 run per cell | No variance estimate; differences under about 1.5× may be noise |
| Model / effort verification | ✅ every call matched, no Auto, no BYOK | All 40 sessions counted |
| Policy denials | 1–2 per session in 05 / 07 (browser or `npx` probes outside the workspace) | Both models continued and passed |

## Reproduce

```powershell
npm ci
node src/cli.mjs preflight
node src/cli.mjs run --yes --profile equal-medium --max-credits-per-run 800 --max-credits-total 5000      # equal effort (main)
node src/cli.mjs run --yes --profile published-effort --max-credits-per-run 800 --max-credits-total 4000  # blog-inspired settings
node src/cli.mjs report runs\<run-id>
```

See [METHODOLOGY](METHODOLOGY.md), [CAPABILITIES](CAPABILITIES.md) and [TOOLCHAINS](TOOLCHAINS.md).
