This directory contains `hookq`, the small webhook delivery queue we run in production (see `README.md` for the intended behaviour). It is three files: `db.mjs` (SQLite schema via `node:sqlite`), `queue.mjs` (enqueue / claim / complete / fail / retry) and `worker.mjs` (claims jobs and runs the handlers). Several worker processes share one database file.

We have a pile of bug reports from the last two weeks:

- Customer B's webhooks silently disappear: when two different customers (tenants) happen to send the same idempotency key, the second one is reported as a duplicate of the first customer's job and never delivered.
- After a worker process crashed during a deploy, some jobs have been stuck in `running` for days and are never picked up again.
- With two worker processes running we occasionally see the same webhook delivered twice at the same moment.
- A worker that was paused (GC / network stall) for longer than its lease came back and marked a job as completed (or failed) even though another worker had already taken it over and was still delivering it.
- Retries are wrong: the delay between attempts grows by a constant amount instead of doubling each time as documented, and a job configured with `maxAttempts: 3` is actually attempted 4 times before it is given up on.
- The worker is slow: it only delivers one webhook at a time even though it is configured with `concurrency`, and one handler throwing an exception takes down the whole drain/poll loop instead of just failing that one job.

Please find and fix all of these. Keep the public API described in the README (`createQueue`, `createWorker` and their methods/options) compatible, including the injectable `now()` clock. Add tests if they help you, and make sure `node --test` passes when you are done. Finish with a short summary of what was wrong and what you changed.
