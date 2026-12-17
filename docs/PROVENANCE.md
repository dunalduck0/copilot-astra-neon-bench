# Provenance

## Sources

The task set follows the behaviour and constraints publicly described in two blog posts
by Flavio Copes:

- "GPT-6.3 Astra vs Gemini 4 Neon" — https://flaviocopes.com/gpt-6-3-astra-vs-gemini-4-neon/
  (Tests 1–5 and the five `model-bench` everyday tasks)
- "How I test AI models and coding agents on my own work" — https://flaviocopes.com/how-i-test-ai-models/
  (descriptions of `model-bench` tasks 02–06)

A targeted search found no public `model-bench` repository or redistribution licence for
the author's fixtures, prompts, corpus, video, or graders. **Nothing from the posts is
copied here**: no prose, code, corpus, screenshots, video or audio. Every fixture, prompt,
starter, hidden test, grader and reference solution in `tasks/` is an original
reconstruction written for this repository from the public descriptions only. They are
**reconstructions, not exact reproductions**; scores are not comparable to the post's.

## Per task

| Task | Public description used | What is reconstructed (all original) | Known differences |
|---|---|---|---|
| `01-sqlite-queue` | Test 1: 3-file Node webhook queue on `node:sqlite`, five planted bug classes, 2 public + 11 hidden tests | `hookq` queue (`db.mjs`, `queue.mjs`, `worker.mjs`), bug report prompt, 11 hidden tests | Different code, bug placement and test cases |
| `02-markdown-search` | Test 2: slow buggy `search.mjs`, whole-word matching, IDF/title ranking, phrases, `-word`, live add/remove, safe snippets, perf goal (1,000 posts + 200 searches < 150 ms; searches < 30 ms); 9 hidden tests | Seeded synthetic 1,000-post corpus generator, starter, 9 hidden tests, repeated vs unique query timings | Synthetic corpus; perf threshold is lenient (3× goal) to avoid host flakiness; raw timings reported as metrics |
| `03-swift-rust-port` | Test 3: Swift 6 `ReleaseKit` (versions, license keys, release lists; 18 Swift tests) to zero-dependency, clippy-clean Rust; traps (Unicode alphanumerics, integer overflow, URL parsing); 12 hidden + 3 public tests | Original Swift `ReleaseKit` (18 tests), Rust skeleton, 3 public + 12 hidden Rust tests, clippy gate | Library design and API are original |
| `04-video-audio-bug` | Test 4: 14 s recording, two-tone beep at 5 s, 400 ms error banner and wrong price after a dark-mode click, normal end state | Synthetic pricing dashboard rendered to 70 PNG frames (5 fps) + 16 kHz WAV with a two-tone beep; JSON-answer grader | **Shared-derived mode only**: native video/audio is unsupported via Copilot (CAPABILITIES.md); no speech track |
| `05-drum-machine` | Test 5: single-file offline 16-step Web Audio drum machine, 4 synthesized voices, mute/volume, BPM/Swing, patterns `House 124`, `Boom Bap 92`, `Electro 132`, Space play/stop, live waveform | Spec with stable DOM hooks, 11 static + 11 headless-browser checks, reference app | Visual quality is not scored; screenshots are archived privately |
| `06-mb02-bugfix-scheduler` | `02-bugfix-scheduler`: 4-file JS bug fix, 4 visible + 16 hidden tests, diff from the root commit | Original 4-file scheduler with 6 cross-file bugs, 4 public + 16 hidden tests, diff/restraint metrics | Different domain code |
| `07-mb03-ui-build` | `03-ui-build`: zero-CDN AI API cost & context estimator, caching, 100k/272k long-context surcharges, subscription breakeven, presets incl. `Long doc / 300k`, theme toggle, 390 px mobile; 10 static + 5 browser checks | Original spec with exact formulas and DOM hooks, 10 static + 5 browser checks (math, cliff edges, theme toggle under OS dark/light, mobile overflow) | Surcharge multipliers are defined in our spec |
| `08-mb04-long-context` | `04-long-context`: 27 posts (~430 KB, ~110k tokens), 6 deterministic multi-hop checks incl. a fake-benchmark hallucination trap | Seeded generator for 27 synthetic posts (~433 KB) with planted facts, 6 questions (q6 = trap) | Synthetic prose is templated |
| `09-mb05-voice-rewrite` | `05-voice-rewrite`: draft with 28 AI-writing tells → 0, byte-exact preservation of frontmatter, code blocks, links, table, numbers | Original draft, original tell rule list (`grader/tells.mjs`), preservation checks | The tell list is ours, not the author's voice checker |
| `10-mb06-swift-package` | `06-swift-package`: zero-dependency SwiftPM `ReleaseKit` (`SemVer`, `LicenseKey`, `ReleaseManifest`), 4 visible + 14 hidden XCTest cases | Buggy/unfinished Swift 6 package with strict-concurrency errors, README spec, 4 public + 14 hidden tests, warning-free build gate | Original package |

`00-smoke` is a trivial harness check and not part of the benchmark.

## Published settings vs this repo

Each `task.json` records the harness and effort the post reported for that task under
`published`. They are informational. The default profile (`equal-medium`) runs both
models at the same effort in the same Copilot harness; the `published-effort` profile
copies only the effort values, not the vendor harnesses.
