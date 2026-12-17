import test from "node:test";
import assert from "node:assert/strict";
import { createQueue } from "../queue.mjs";

test("enqueue, claim and complete a job", async () => {
  let t = 1_000_000;
  const queue = createQueue({ now: () => t });
  try {
    const { id, deduplicated } = await queue.enqueue({ tenant: "acme", type: "order.created", payload: { order: 7 } });
    assert.equal(deduplicated, false);
    const job = await queue.claim("w1");
    assert.equal(job.id, id);
    assert.deepEqual(job.payload, { order: 7 });
    assert.equal(await queue.claim("w2"), null);
    assert.equal(await queue.complete(job), true);
    assert.equal((await queue.get(id)).status, "done");
  } finally {
    queue.close();
  }
});

test("same tenant and idempotency key is deduplicated", async () => {
  const queue = createQueue({ now: () => 5_000 });
  try {
    const a = await queue.enqueue({ tenant: "acme", type: "order.created", idempotencyKey: "evt_1" });
    const b = await queue.enqueue({ tenant: "acme", type: "order.created", idempotencyKey: "evt_1" });
    assert.equal(b.id, a.id);
    assert.equal(b.deduplicated, true);
  } finally {
    queue.close();
  }
});
