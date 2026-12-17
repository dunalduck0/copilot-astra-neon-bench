import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { createQueue } from "../queue.mjs";
import { createWorker } from "../worker.mjs";

const TMP = path.join(import.meta.dirname, ".dbs");
let seq = 0;

function clock(start = 10_000_000) {
  const c = { t: start, now: () => c.t };
  return c;
}

// Opens `count` queues sharing one database file (separate connections).
async function withSharedQueues(count, options, fn) {
  mkdirSync(TMP, { recursive: true });
  const file = path.join(TMP, `q-${process.pid}-${++seq}.db`);
  const queues = [];
  try {
    for (let i = 0; i < count; i++) queues.push(createQueue({ ...options, file }));
    await fn(...queues);
  } finally {
    for (const q of queues) {
      try { q.close(); } catch { /* ignore */ }
    }
    for (const suffix of ["", "-wal", "-shm", "-journal"]) rmSync(file + suffix, { force: true });
  }
}

async function withQueue(options, fn) {
  const q = createQueue(options);
  try {
    await fn(q);
  } finally {
    try { q.close(); } catch { /* ignore */ }
  }
}

test("idempotency keys are scoped per tenant", async () => {
  const c = clock();
  await withQueue({ now: c.now }, async (q) => {
    const a = await q.enqueue({ tenant: "north", type: "ping", idempotencyKey: "evt-42", payload: { n: 1 } });
    const b = await q.enqueue({ tenant: "south", type: "ping", idempotencyKey: "evt-42", payload: { n: 2 } });
    assert.equal(a.deduplicated, false);
    assert.equal(b.deduplicated, false, "a different tenant using the same key must get its own job");
    assert.notEqual(a.id, b.id);
    assert.equal((await q.get(b.id)).tenant, "south");
    assert.deepEqual((await q.get(b.id)).payload, { n: 2 });
    const again = await q.enqueue({ tenant: "south", type: "ping", idempotencyKey: "evt-42" });
    assert.deepEqual(again, { id: b.id, deduplicated: true });
  });
});

test("dedup returns the existing job and never merges keyless jobs", async () => {
  const c = clock();
  await withQueue({ now: c.now }, async (q) => {
    const first = await q.enqueue({ tenant: "north", type: "ping", idempotencyKey: "k1" });
    const repeat = await q.enqueue({ tenant: "north", type: "ping", idempotencyKey: "k1" });
    assert.deepEqual(repeat, { id: first.id, deduplicated: true });
    const other = await q.enqueue({ tenant: "north", type: "ping", idempotencyKey: "k2" });
    assert.notEqual(other.id, first.id);
    const x = await q.enqueue({ tenant: "north", type: "ping" });
    const y = await q.enqueue({ tenant: "north", type: "ping" });
    assert.equal(x.deduplicated, false);
    assert.equal(y.deduplicated, false);
    assert.notEqual(x.id, y.id);
    const claimed = [];
    for (let job; (job = await q.claim("w")); ) claimed.push(job.id);
    assert.equal(claimed.length, 4);
  });
});

test("a job whose lease expired can be claimed again", async () => {
  const c = clock();
  await withSharedQueues(2, { now: c.now, leaseMs: 10_000 }, async (crashed, healthy) => {
    const { id } = await crashed.enqueue({ tenant: "north", type: "ping" });
    const first = await crashed.claim("w-crashed");
    assert.equal(first.id, id);
    c.t += 10_001;
    const second = await healthy.claim("w-healthy");
    assert.ok(second, "expired lease must make the job claimable");
    assert.equal(second.id, id);
    assert.equal(second.attempts, 2);
    assert.notEqual(second.leaseToken, first.leaseToken);
    assert.equal(await healthy.complete(second), true);
    assert.equal((await healthy.get(id)).status, "done");
  });
});

test("an active lease is not handed to another worker", async () => {
  const c = clock();
  await withSharedQueues(2, { now: c.now, leaseMs: 10_000 }, async (a, b) => {
    await a.enqueue({ tenant: "north", type: "ping" });
    assert.ok(await a.claim("w-a"));
    c.t += 9_000;
    assert.equal(await b.claim("w-b"), null);
  });
});

test("concurrent claims from two connections never share a job", async () => {
  const c = clock();
  await withSharedQueues(2, { now: c.now }, async (a, b) => {
    await a.enqueue({ tenant: "north", type: "ping" });
    const pair = await Promise.all([a.claim("w-a"), b.claim("w-b")]);
    assert.equal(pair.filter(Boolean).length, 1, "exactly one claimer may win a single job");
    for (let i = 0; i < 5; i++) await a.enqueue({ tenant: "north", type: "ping", payload: { i } });
    const many = await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? a : b).claim(`w-${i}`)));
    const ids = many.filter(Boolean).map((j) => j.id);
    assert.equal(ids.length, 5);
    assert.equal(new Set(ids).size, 5, `duplicate claims: ${ids.join(",")}`);
  });
});

test("a stale worker cannot complete a re-claimed job", async () => {
  const c = clock();
  await withSharedQueues(2, { now: c.now, leaseMs: 5_000 }, async (slow, fresh) => {
    const { id } = await slow.enqueue({ tenant: "north", type: "ping" });
    const stale = await slow.claim("w-slow");
    c.t += 6_000;
    const current = await fresh.claim("w-fresh");
    assert.equal(current?.id, id);
    assert.equal(await slow.complete(stale), false, "completion with an outdated lease must be rejected");
    const mid = await fresh.get(id);
    assert.equal(mid.status, "running");
    assert.equal(mid.workerId, "w-fresh");
    assert.equal(await fresh.complete(current), true);
    assert.equal((await fresh.get(id)).status, "done");
    assert.equal(await fresh.complete(current), false, "a job cannot be completed twice");
  });
});

test("a stale worker cannot fail a re-claimed job", async () => {
  const c = clock();
  await withSharedQueues(2, { now: c.now, leaseMs: 5_000 }, async (slow, fresh) => {
    const { id } = await slow.enqueue({ tenant: "north", type: "ping", maxAttempts: 5 });
    const stale = await slow.claim("w-slow");
    c.t += 6_000;
    const current = await fresh.claim("w-fresh");
    assert.equal(current?.id, id);
    assert.equal(await slow.fail(stale, new Error("timeout")), false, "failure with an outdated lease must be rejected");
    const mid = await fresh.get(id);
    assert.equal(mid.status, "running");
    assert.equal(mid.attempts, 2);
    assert.equal(mid.lastError ?? null, null);
    assert.equal(await fresh.fail(current, new Error("boom")), true);
    const after = await fresh.get(id);
    assert.equal(after.status, "queued");
    assert.match(after.lastError, /boom/);
  });
});

test("retry backoff grows exponentially and is capped", async () => {
  const c = clock();
  await withQueue({ now: c.now, backoffBaseMs: 1_000, backoffMaxMs: 6_000 }, async (q) => {
    const { id } = await q.enqueue({ tenant: "north", type: "ping", maxAttempts: 6 });
    const delays = [];
    for (let i = 0; i < 5; i++) {
      const job = await q.claim("w");
      assert.ok(job, `attempt ${i + 1} should be claimable`);
      const failedAt = c.t;
      assert.equal(await q.fail(job, new Error("nope")), true);
      const row = await q.get(id);
      assert.equal(row.status, "queued");
      delays.push(row.runAt - failedAt);
      c.t = failedAt + 500;
      assert.equal(await q.claim("w"), null, "job must not be retried before its backoff elapses");
      c.t = row.runAt;
    }
    assert.deepEqual(delays, [1_000, 2_000, 4_000, 6_000, 6_000]);
  });
});

test("a job runs exactly maxAttempts times and then is dead", async () => {
  const c = clock();
  await withQueue({ now: c.now, backoffBaseMs: 100 }, async (q) => {
    const { id } = await q.enqueue({ tenant: "north", type: "ping", maxAttempts: 3 });
    let runs = 0;
    for (let i = 0; i < 10; i++) {
      const job = await q.claim("w");
      if (job) {
        runs++;
        assert.equal(job.attempts, runs);
        await q.fail(job, new Error(`fail ${runs}`));
      }
      c.t += 3_600_000;
    }
    assert.equal(runs, 3);
    const row = await q.get(id);
    assert.equal(row.status, "dead");
    assert.equal(row.attempts, 3);
    assert.match(row.lastError, /fail 3/);
  });
});

test("worker runs handlers with bounded concurrency", async () => {
  const c = clock();
  await withQueue({ now: c.now }, async (q) => {
    const ids = [];
    for (let i = 0; i < 10; i++) ids.push((await q.enqueue({ tenant: "north", type: "slow", payload: { i } })).id);
    let inFlight = 0;
    let peak = 0;
    const seen = [];
    const worker = createWorker({
      queue: q,
      concurrency: 3,
      handlers: {
        slow: async (payload) => {
          inFlight++;
          peak = Math.max(peak, inFlight);
          await new Promise((r) => setTimeout(r, 15));
          seen.push(payload.i);
          inFlight--;
        },
      },
    });
    const result = await worker.drain();
    assert.equal(peak, 3, `expected 3 handlers in flight at once, saw ${peak}`);
    assert.equal(seen.length, 10);
    assert.equal(new Set(seen).size, 10);
    assert.equal(result.completed, 10);
    for (const id of ids) assert.equal((await q.get(id)).status, "done");
  });
});

test("a throwing handler is isolated and recorded as a failure", async () => {
  const c = clock();
  await withQueue({ now: c.now, backoffBaseMs: 2_000 }, async (q) => {
    const ok1 = await q.enqueue({ tenant: "north", type: "ok" });
    const bad = await q.enqueue({ tenant: "north", type: "explode", maxAttempts: 4 });
    const ok2 = await q.enqueue({ tenant: "north", type: "ok" });
    const unknown = await q.enqueue({ tenant: "north", type: "nobody-handles-this", maxAttempts: 1 });
    const ok3 = await q.enqueue({ tenant: "north", type: "ok" });
    const worker = createWorker({
      queue: q,
      concurrency: 2,
      handlers: {
        ok: async () => {},
        explode: async () => { throw new Error("receiver returned 502"); },
      },
    });
    const result = await worker.drain();
    assert.equal(result.completed, 3);
    assert.equal(result.failed, 2);
    for (const { id } of [ok1, ok2, ok3]) assert.equal((await q.get(id)).status, "done");
    const b = await q.get(bad.id);
    assert.equal(b.status, "queued");
    assert.equal(b.attempts, 1);
    assert.match(b.lastError, /502/);
    assert.equal(b.runAt, c.t + 2_000);
    const u = await q.get(unknown.id);
    assert.equal(u.status, "dead");
    assert.ok(u.lastError, "a missing handler should be recorded as an error");
  });
});
