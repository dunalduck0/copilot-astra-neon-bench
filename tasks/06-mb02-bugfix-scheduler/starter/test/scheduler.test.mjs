import test from "node:test";
import assert from "node:assert/strict";
import { createScheduler } from "../src/scheduler.mjs";

// 2026-01-05 is a Monday.
const at = (clock) => createScheduler({ now: () => clock });

test("daily task first runs at its time later today", () => {
  const s = at("2026-01-05T08:00");
  const id = s.add({ name: "report", rule: { type: "daily", at: "09:00" } });
  assert.equal(s.nextRun(id), "2026-01-05T09:00");
});

test("weekly task runs on the next listed weekday", () => {
  const s = at("2026-01-05T10:00");
  const id = s.add({ name: "standup", rule: { type: "weekly", days: [3], at: "09:00" } });
  assert.equal(s.nextRun(id), "2026-01-07T09:00");
});

test("weekly task still runs today if its time has not passed", () => {
  const s = at("2026-01-05T08:00");
  const id = s.add({ name: "standup", rule: { type: "weekly", days: [1, 4], at: "09:00" } });
  assert.equal(s.nextRun(id), "2026-01-05T09:00");
});

test("interval task accepts combined durations", () => {
  const s = at("2026-01-05T08:00");
  const id = s.add({ name: "sync", rule: { type: "interval", every: "1h30m", start: "2026-01-05T08:00" } });
  assert.equal(s.nextRun(id), "2026-01-05T09:30");
});
