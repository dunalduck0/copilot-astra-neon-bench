# hookq

A small webhook delivery queue stored in SQLite (Node's built-in `node:sqlite`, Node >= 22.5).
Several worker processes may share one database file.

- `db.mjs` – opens the database and creates the schema.
- `queue.mjs` – `createQueue(options)`: enqueue / claim / complete / fail.
- `worker.mjs` – `createWorker({ queue, handlers, concurrency })`: claims jobs and runs handlers.

Run the tests with `npm test` (or `node --test`).

## Queue API

```js
const queue = createQueue({
  file: "hooks.db",      // ":memory:" by default
  now: () => Date.now(), // clock, injectable for tests (milliseconds)
  leaseMs: 30_000,       // how long a claimed job is reserved for its worker
  maxAttempts: 3,        // default per job
  backoffBaseMs: 1_000,
  backoffMaxMs: 900_000,
});
```

- `await queue.enqueue({ tenant, type, payload, idempotencyKey?, maxAttempts?, delayMs? })`
  → `{ id, deduplicated }`. Idempotency keys are chosen by each tenant (customer); enqueueing
  the same key again **for the same tenant** returns the existing job id with
  `deduplicated: true` instead of creating a new job.
- `await queue.claim(workerId)` → a job object (`{ id, tenant, type, payload, attempts, leaseToken, ... }`)
  or `null` when nothing is due. A claimed job is leased to that worker for `leaseMs`; if the
  worker dies, the job becomes claimable again once the lease expires.
- `await queue.complete(job)` → `true` if the completion was recorded.
- `await queue.fail(job, error)` → `true` if the failure was recorded. The job is retried after a
  backoff of `backoffBaseMs * 2^(attempt - 1)` (capped at `backoffMaxMs`) until it has been
  attempted `maxAttempts` times in total, then it becomes `dead`.
- `await queue.get(id)` → the job (`status` is one of `queued`, `running`, `done`, `dead`).
- `queue.close()`

## Worker API

```js
const worker = createWorker({ queue, handlers: { "invoice.paid": async (payload, job) => {...} }, concurrency: 4 });
await worker.drain(); // runs every due job, up to `concurrency` at a time → { completed, failed }
worker.start();       // poll every pollIntervalMs
await worker.stop();
```
