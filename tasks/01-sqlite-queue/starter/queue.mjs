import { randomBytes } from "node:crypto";
import { promisify } from "node:util";
import { openDatabase } from "./db.mjs";

const randomBytesAsync = promisify(randomBytes);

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
    VALUES (?, ?, ?, ?, 'queued', 0, ?, ?, ?, ?)`);
  const findByKey = db.prepare(`SELECT id FROM jobs WHERE idempotency_key = ?`);
  const nextReady = db.prepare(`
    SELECT * FROM jobs WHERE status = 'queued' AND run_at <= ? ORDER BY run_at, id LIMIT 1`);
  const markRunning = db.prepare(`
    UPDATE jobs SET status = 'running', attempts = attempts + 1, lease_token = ?, lease_until = ?, worker_id = ?, updated_at = ?
    WHERE id = ?`);
  const markDone = db.prepare(`
    UPDATE jobs SET status = 'done', lease_token = NULL, lease_until = NULL, updated_at = ? WHERE id = ?`);
  const markRetry = db.prepare(`
    UPDATE jobs SET status = 'queued', run_at = ?, last_error = ?, lease_token = NULL, lease_until = NULL, updated_at = ?
    WHERE id = ?`);
  const markDead = db.prepare(`
    UPDATE jobs SET status = 'dead', last_error = ?, lease_token = NULL, lease_until = NULL, updated_at = ? WHERE id = ?`);
  const byId = db.prepare(`SELECT * FROM jobs WHERE id = ?`);

  function backoffMs(attempt) {
    return Math.min(opts.backoffMaxMs, opts.backoffBaseMs * attempt);
  }

  return {
    async enqueue({ tenant, type, payload = {}, idempotencyKey = null, maxAttempts = opts.maxAttempts, delayMs = 0 }) {
      if (!tenant) throw new TypeError("tenant is required");
      if (!type) throw new TypeError("type is required");
      if (idempotencyKey != null) {
        const existing = findByKey.get(idempotencyKey);
        if (existing) return { id: Number(existing.id), deduplicated: true };
      }
      const t = now();
      const res = insert.run(tenant, idempotencyKey, type, JSON.stringify(payload), maxAttempts, t + delayMs, t, t);
      return { id: Number(res.lastInsertRowid), deduplicated: false };
    },

    async claim(workerId = "worker") {
      const row = nextReady.get(now());
      if (!row) return null;
      const leaseToken = (await randomBytesAsync(12)).toString("hex");
      const t = now();
      markRunning.run(leaseToken, t + opts.leaseMs, workerId, t, row.id);
      return toJob({
        ...row,
        status: "running",
        attempts: row.attempts + 1,
        lease_token: leaseToken,
        lease_until: t + opts.leaseMs,
        worker_id: workerId,
      });
    },

    async complete(job) {
      markDone.run(now(), job.id);
      return true;
    },

    async fail(job, error) {
      const row = byId.get(job.id);
      if (!row) return false;
      const message = String(error?.message ?? error);
      const t = now();
      if (row.attempts > row.max_attempts) markDead.run(message, t, job.id);
      else markRetry.run(t + backoffMs(row.attempts), message, t, job.id);
      return true;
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
