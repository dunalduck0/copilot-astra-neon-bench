# minute-scheduler

A tiny, timezone-free task scheduler. All times are strings of the form `YYYY-MM-DDTHH:MM`
and are treated as plain wall-clock minutes (no time zones, no DST).

```js
import { createScheduler } from "./src/scheduler.mjs";

const s = createScheduler({ now: () => "2026-01-05T08:00" });
const id = s.add({ name: "report", priority: 1, rule: { type: "daily", at: "09:00" } });
s.nextRun(id);                                   // "2026-01-05T09:00"
s.tick("2026-01-05T09:00");                      // [{ id, name: "report", at: "2026-01-05T09:00" }]
s.upcoming("2026-01-05T00:00", "2026-01-08T00:00");
```

## Rules

| rule | meaning |
| --- | --- |
| `{ type: "daily", at: "HH:MM" }` | every day at that time |
| `{ type: "weekly", days: [1, 3], at: "HH:MM" }` | on the listed weekdays (0 = Sunday … 6 = Saturday) |
| `{ type: "interval", every: "1h30m", start: "YYYY-MM-DDTHH:MM" }` | at `start`, `start + every`, `start + 2·every`, … (durations use `d`, `h`, `m`) |

## Semantics

- A task's next run is always the first occurrence **strictly after** the reference time
  (creation time for `add`, the tick time for `tick`).
- `tick(at)` runs each due task once (missed occurrences are coalesced), then reschedules it to
  its next occurrence after `at`. Interval tasks stay on their `start + k·every` grid.
- Run order and `upcoming` order: higher `priority` first (default 0), then earlier scheduled
  time, then the order tasks were added. (`upcoming` sorts by time first.)
- `upcoming(from, to)` lists occurrences in the half-open window `[from, to)`.
- The scheduler never modifies the objects you pass to it.

## Modules

- `src/time.mjs` – `parseTime`, `parseDuration`, `toStamp`, `fromStamp`, `weekdayOf`, …
- `src/recurrence.mjs` – rule validation and next-occurrence math
- `src/queue.mjs` – `TaskQueue`, a priority queue used to order due tasks
- `src/scheduler.mjs` – `createScheduler`, the public entry point

Run the tests with `npm test`.
