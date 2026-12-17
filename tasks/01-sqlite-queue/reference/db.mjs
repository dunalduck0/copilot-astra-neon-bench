import { DatabaseSync } from "node:sqlite";

export function openDatabase(file = ":memory:") {
  const db = new DatabaseSync(file);
  db.exec("PRAGMA busy_timeout = 5000");
  if (file !== ":memory:") db.exec("PRAGMA journal_mode = WAL");
  migrate(db);
  return db;
}

export function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant          TEXT    NOT NULL,
      idempotency_key TEXT,
      type            TEXT    NOT NULL,
      payload         TEXT    NOT NULL,
      status          TEXT    NOT NULL DEFAULT 'queued',
      attempts        INTEGER NOT NULL DEFAULT 0,
      max_attempts    INTEGER NOT NULL,
      run_at          INTEGER NOT NULL,
      lease_token     TEXT,
      lease_until     INTEGER,
      worker_id       TEXT,
      last_error      TEXT,
      created_at      INTEGER NOT NULL,
      updated_at      INTEGER NOT NULL
    );
    DROP INDEX IF EXISTS jobs_idempotency;
    CREATE UNIQUE INDEX IF NOT EXISTS jobs_tenant_idempotency ON jobs (tenant, idempotency_key);
    CREATE INDEX IF NOT EXISTS jobs_ready ON jobs (status, run_at);
  `);
}
