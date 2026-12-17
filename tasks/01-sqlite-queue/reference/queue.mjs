import { randomUUID } from "node:crypto";
import { openDatabase } from "./db.mjs";

export const DEFAULTS = {
  leaseMs: 30_000,
  maxAttempts: 3,
  backoffBaseMs: 1_000,
  backoffMaxMs: 15 * 60_000,
};

function toJob(row) {
  return {
    id: Number(row.id),
    tenant: row.tenant,
    idempotencyKey: row.idempotency_key,
    type: row.type,
    payload: JSON.parse(row.payload),
    status: row.status,
    attempts: row.attempts,
    maxAttempts: row.max_attempts,
    runAt: row.run_at,
    leaseToken: row.lease_token,
    leaseUntil: row.lease_until,
    workerId: row.worker_id,
    lastError: row.last_error,
  };
}

export function createQueue(options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const now = opts.now ?? Date.now;
  const db = openDatabase(opts.file);

  const insert = db.prepare(`
    INSERT INTO jobs (tenant, idempotency_key, type, payload, status, attempts, max_attempts, run_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'queued', 0, ?, ?, ?, ?)
    ON CONFLICT (tenant, idempotency_key) DO NOTHING
    RETURNING id`);
  const findByKey = db.prepare(`SELECT id FROM jobs WHERE tenant = ? AND idempotency_key = ?`);
  // A running job whose lease expired on its final attempt is not retried again.
  const buryExpired = db.prepare(`
    UPDATE jobs SET status = 'dead', last_error = COALESCE(last_error, 'lease expired'),
      lease_token = NULL, lease_until = NULL, updated_at = $now
    WHERE status = 'running' AND lease_until <= $now AND attempts >= max_attempts`);
  // Single statement => atomic across connections: only one claimer can win a row.
  const claimNext = db.prepare(`
    UPDATE jobs SET status = 'running', attempts = attempts + 1, lease_token = $token,
      lease_until = $until, worker_id = $worker, updated_at = $now
    WHERE id = (
      SELECT id FROM jobs
      WHERE (status = 'queued' AND run_at <= $now) OR (status = 'running' AND lease_until <= $now)
      ORDER BY run_at, id LIMIT 1)
    RETURNING *`);
  const markDone = db.prepare(`
    UPDATE jobs SET status = 'done', lease_token = NULL, lease_until = NULL, updated_at = ?
    WHERE id = ? AND status = 'running' AND lease_token = ?`);
  const markFailed = db.prepare(`
    UPDATE jobs SET status = ?, run_at = ?, last_error = ?, lease_token = NULL, lease_until = NULL, updated_at = ?
    WHERE id = ? AND status = 'running' AND lease_token = ?`);
  const byId = db.prepare(`SELECT * FROM jobs WHERE id = ?`);

  function backoffMs(attempt) {
    return Math.min(opts.backoffMaxMs, opts.backoffBaseMs * 2 ** (Math.max(1, attempt) - 1));
  }

  return {
    async enqueue({ tenant, type, payload = {}, idempotencyKey = null, maxAttempts = opts.maxAttempts, delayMs = 0 }) {
      if (!tenant) throw new TypeError("tenant is required");
      if (!type) throw new TypeError("type is required");
      const t = now();
      const row = insert.get(tenant, idempotencyKey, type, JSON.stringify(payload), maxAttempts, t + delayMs, t, t);
      if (row) return { id: Number(row.id), deduplicated: false };
      return { id: Number(findByKey.get(tenant, idempotencyKey).id), deduplicated: true };
    },

    async claim(workerId = "worker") {
      const t = now();
      buryExpired.run({ $now: t });
      const row = claimNext.get({ $token: randomUUID(), $until: t + opts.leaseMs, $worker: workerId, $now: t });
      return row ? toJob(row) : null;
    },

    async complete(job) {
      return markDone.run(now(), job.id, job.leaseToken).changes === 1;
    },

    async fail(job, error) {
      const row = byId.get(job.id);
      if (!row || row.status !== "running" || row.lease_token !== job.leaseToken) return false;
      const t = now();
      const dead = row.attempts >= row.max_attempts;
      const runAt = dead ? row.run_at : t + backoffMs(row.attempts);
      const message = String(error?.message ?? error);
      return markFailed.run(dead ? "dead" : "queued", runAt, message, t, job.id, job.leaseToken).changes === 1;
    },

    async get(id) {
      const row = byId.get(id);
      return row ? toJob(row) : null;
    },

    backoffMs,

    close() {
      db.close();
    },
  };
}
