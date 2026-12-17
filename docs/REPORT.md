# Benchmark report: GPT-6.3 Astra vs Gemini 4 Neon via the GitHub Copilot SDK

> **Scope.** Two models, ten tasks, both models ran at `medium`, **one session per task and model**. Tasks are
> original fixtures ([PROVENANCE](PROVENANCE.md)). All figures come from `results.jsonl` of that run;
> per-session detail is in [RESULTS](RESULTS.md).
>
> **Both models ran at `medium`.** Each provider defines its own `medium`, so the shared name does not imply
> the same amount of reasoning, compute, token use or cost (see reasoning tokens below).

## At a glance (sum or count over 10 tasks)

| Measure | GPT-6.3 Astra | Gemini 4 Neon |
|---|---:|---:|
| Tasks passed (all public + hidden checks) | 10 of 10 | 10 of 10 |
| Tasks where it finished faster | **10 of 10** | 0 of 10 |
| Tasks where it used fewer Copilot credits | 2 of 10 | **8 of 10** |
| Copilot AI credits | 575.4 | **405.4** (−29.5% vs Astra) |
| Wall time, sum of 10 sessions | **10m 27s** | 32m 42s |
| Wall time per session, mean (range) | **1m 03s** (4.9s – 1m 51s) | 3m 16s (24.4s – 6m 35s) |
| Tool calls | 97 | 123 |
| Input tokens | 854,595 | 1,756,222 |
| ↳ of which cached input | 402,535 | 1,308,011 |
| Output tokens | 39,566 | 167,537 |
| ↳ of which reasoning | 593 | 76,004 |

Cached input is counted within input tokens, and reasoning within output tokens. On all 20 sessions, Copilot
credits match catalog prices applied to uncached input, cached input, cache writes and output, with no separate
charge for reasoning (within 0.005 credits). Astra's input also includes 196,766 cache-write tokens; Neon
reported none.

**Takeaways**

| # | Finding | Confidence |
|---|---|---|
| 1 | No correctness gap on this task set: every public and hidden check passed for both models | Medium: one session per task, short tasks |
| 2 | Astra finished every task faster | High for this setup |
| 3 | Neon used fewer credits in total despite using more tokens, because its per-token price is lower | Medium: cost depends on run-to-run token variance |
| 4 | Long-context Q&A is Astra's most expensive task (higher input price) | Medium |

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
| Credit caps (user-approved) | 800 per session · 5,000 total; none were hit |
| Bench revision | `21b7aa9` |

## Per-task results

Bar colors: 🟦 Astra · 🟧 Neon. Bars are scaled to the largest value in their table.

### Wall time per session

| Task | Astra | | Neon | | Neon ÷ Astra |
|---|---:|---|---:|---|---:|
| **01** SQLite queue | 1m 01s | 🟦🟦🟦 | 3m 23s | 🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧 | 3.33× |
| **02** Markdown search | 1m 13s | 🟦🟦🟦🟦 | 6m 35s | 🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧 | 5.44× |
| **03** Swift-to-Rust port | 1m 51s | 🟦🟦🟦🟦🟦🟦 | 4m 07s | 🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧 | 2.21× |
| **04** Video+audio bug | 28.3s | 🟦 | 1m 30s | 🟧🟧🟧🟧🟧 | 3.17× |
| **05** Drum machine | 1m 48s | 🟦🟦🟦🟦🟦 | 4m 44s | 🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧 | 2.62× |
| **06** Scheduler bugfix | 39.2s | 🟦🟦 | 2m 17s | 🟧🟧🟧🟧🟧🟧🟧 | 3.48× |
| **07** Pricing UI | 1m 50s | 🟦🟦🟦🟦🟦🟦 | 3m 36s | 🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧 | 1.97× |
| **08** Long-context Q&A | 4.9s | 🟦 | 24.4s | 🟧 | 4.96× |
| **09** Voice rewrite | 17.8s | 🟦 | 1m 03s | 🟧🟧🟧 | 3.57× |
| **10** Swift 6 package | 1m 14s | 🟦🟦🟦🟦 | 5m 02s | 🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧 | 4.11× |

### Copilot AI credits per session

| Task | Astra | | Neon | | Neon ÷ Astra |
|---|---:|---|---:|---|---:|
| **01** SQLite queue | 62.1 | 🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦 | 38.0 | 🟧🟧🟧🟧🟧🟧🟧🟧 | 0.61× |
| **02** Markdown search | 70.3 | 🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦 | 70.6 | 🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧 | 1.00× |
| **03** Swift-to-Rust port | 85.5 | 🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦 | 51.5 | 🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧 | 0.60× |
| **04** Video+audio bug | 28.0 | 🟦🟦🟦🟦🟦🟦 | 23.1 | 🟧🟧🟧🟧🟧 | 0.82× |
| **05** Drum machine | 57.8 | 🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦 | 53.4 | 🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧 | 0.92× |
| **06** Scheduler bugfix | 41.2 | 🟦🟦🟦🟦🟦🟦🟦🟦🟦 | 26.7 | 🟧🟧🟧🟧🟧🟧 | 0.65× |
| **07** Pricing UI | 64.0 | 🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦 | 45.4 | 🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧 | 0.71× |
| **08** Long-context Q&A | 95.5 | 🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦 | 32.2 | 🟧🟧🟧🟧🟧🟧🟧 | 0.34× |
| **09** Voice rewrite | 10.1 | 🟦🟦 | 12.4 | 🟧🟧🟧 | 1.23× |
| **10** Swift 6 package | 61.0 | 🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦🟦 | 52.0 | 🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧🟧 | 0.85× |

### Tokens per session

| Task | Astra input (of which cached) | Neon input (of which cached) | Input, Neon ÷ Astra | Astra output (of which reasoning) | Neon output (of which reasoning) | Output, Neon ÷ Astra |
|---|---:|---:|---:|---:|---:|---:|
| **01** SQLite queue | 101k (49.3k) | 140k (105k) | 1.39× | 4.1k (109) | 17.3k (9.3k) | 4.23× |
| **02** Markdown search | 130k (72.6k) | 403k (343k) | 3.11× | 4.7k (189) | 31.6k (16.0k) | 6.69× |
| **03** Swift-to-Rust port | 153k (96.1k) | 265k (212k) | 1.73× | 8.0k (14) | 21.6k (8.0k) | 2.68× |
| **04** Video+audio bug | 41.4k (16.3k) | 135k (94.7k) | 3.25× | 1.5k (0) | 6.4k (2.2k) | 4.33× |
| **05** Drum machine | 52.9k (20.8k) | 204k (160k) | 3.86× | 7.4k (178) | 25.3k (8.6k) | 3.42× |
| **06** Scheduler bugfix | 67.5k (31.0k) | 107k (82.2k) | 1.59× | 2.3k (0) | 12.0k (6.7k) | 5.31× |
| **07** Pricing UI | 70.0k (32.4k) | 181k (143k) | 2.59× | 7.7k (103) | 21.2k (5.6k) | 2.77× |
| **08** Long-context Q&A | 96.0k (0) | 98.1k (0) | 1.02× | 45 (0) | 1.8k (1.8k) | 40.71× |
| **09** Voice rewrite | 5.4k (0) | 5.4k (0) | 0.99× | 1.3k (0) | 7.2k (5.8k) | 5.41× |
| **10** Swift 6 package | 138k (84.1k) | 218k (168k) | 1.58× | 2.5k (0) | 23.1k (12.1k) | 9.13× |

API-list-price estimates per session: [RESULTS](RESULTS.md).

## Capability and validity notes

| Topic | Status | Effect on this report |
|---|---|---|
| Native video / audio input | ❌ Copilot model catalog lists images + PDF only, for both models | Task 04 ran in **shared-derived** mode (frames + WAV-derived data on disk), not native MP4/audio/FPS |
| Task length | Every session finished in under 7 minutes | Short tasks; with every hidden check passed, this set does not separate the models on correctness |
| Repetitions | One session per task and model | No variance estimate; small differences may be noise |
| Harness | Copilot runtime with its own system prompt and tools | Results reflect Copilot's agent harness, not each vendor's native tooling |
| Task fixtures | Original fixtures, one per task | Conclusions apply to this task set only |
| Policy denials | Browser or `npx` probes outside the workspace in tasks 05 and 07 were denied | Both models continued and passed |

## Reproduce

```powershell
npm ci
node src/cli.mjs preflight
node src/cli.mjs run --yes --profile medium --max-credits-per-run 800 --max-credits-total 5000
node src/cli.mjs report runs\<run-id>
```

See [METHODOLOGY](METHODOLOGY.md), [CAPABILITIES](CAPABILITIES.md) and [TOOLCHAINS](TOOLCHAINS.md).
