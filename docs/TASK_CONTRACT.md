# Task contract

Every task lives in `tasks/<id>/` and is self-describing. The runner never copies
anything except `starter/` (agent mode) into the candidate workspace. Graders,
hidden tests, references and generators stay in the repo, outside the workspace.

```
tasks/<id>/
  task.json          # metadata (below)
  prompt.md          # exact prompt sent to both models (identical per pair)
  starter/           # agent mode: copied into a fresh workspace, git init + root commit
  build.mjs          # optional: deterministic fixture generator -> generated/ (gitignored)
  grader/grade.mjs   # default export async grade(ctx) -> GradeResult
  grader/...         # hidden tests and grader data (never shown to the model)
  reference/         # reference solution used ONLY by `selftest` to validate the grader
    answer.md        # chat-mode tasks: reference final answer
```

## task.json

```jsonc
{
  "id": "01-sqlite-queue",
  "order": 1,
  "title": "Fix a buggy SQLite webhook job queue",
  "group": "matchup",               // "matchup" (5 hard tests) | "model-bench" (everyday 02-06)
  "publicSource": { "url": "https://flaviocopes.com/...", "section": "Test 1" },
  "reconstruction": "One sentence on what was reconstructed and why it is not the original.",
  "mode": "agent",                  // "agent": tools in a workspace | "chat": single answer, no tools
  "tools": "full",                  // "full" | "readonly" | "none"
  "requires": ["node"],             // any of: node, cargo, swift, browser
  "timeoutMinutes": 25,
  "published": {                    // settings the public post reported (informational only)
    "gpt-6.3-astra": { "harness": "Codex CLI", "effort": "medium" },
    "gemini-4-neon": { "harness": "Antigravity (agy)", "effort": "high" }
  },
  "build": "build.mjs",             // optional
  "baselineShouldFail": true        // selftest asserts the untouched starter does NOT pass
}
```

## Prompt templating

`prompt.md` may contain `{{file:relative/path}}` placeholders (relative to the task
dir). The runner inlines the file content verbatim. This is how chat tasks embed a
corpus or draft so that both models receive byte-identical input.

## Grader interface

```js
export default async function grade(ctx) {
  // ctx.workspace   absolute path of the candidate workspace (agent mode; may be empty dir in chat mode)
  // ctx.answer      final assistant message text (string, may be "")
  // ctx.taskDir     absolute path of tasks/<id>
  // ctx.scratchDir  fresh empty directory for the grader (copy workspace here before adding hidden tests)
  // ctx.env         environment with toolchain PATH additions (pass to runCmd)
  // ctx.log(msg)
  return summarize(checks, { metrics, notes });   // from src/grading/helpers.mjs
  // or blocked("cargo not found")
}
```

Rules:

- Never write into `ctx.workspace`. Copy it to `ctx.scratchDir` first (`copyTree`).
- Execute candidate code only in subprocesses with timeouts (`runCmd`, `runNodeTests`).
- Check groups: `public` (tests the model could see), `hidden`, `static`, `browser`,
  `lint`, `answer`, `perf`, `preservation`.
- Report a missing toolchain with `blocked(...)`, never as a failed score.
- Graders exercise ordinary functional behaviour only.
