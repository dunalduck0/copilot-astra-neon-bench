import test from "node:test";
import assert from "node:assert/strict";
import { createScheduler } from "../src/scheduler.mjs";
import { TaskQueue } from "../src/queue.mjs";
import { fromStamp, parseDuration, parseTime, toStamp, weekdayOf } from "../src/time.mjs";

// 2026-01-04 is a Sunday, 2026-01-05 a Monday.
function clocked(start) {
  const c = { now: start };
  c.s = createScheduler({ now: () => c.now });
  return c;
}

test("parseDuration sums combined units", () => {
  assert.equal(parseDuration("45m"), 45);
  assert.equal(parseDuration("2h"), 120);
  assert.equal(parseDuration("1h30m"), 90);
  assert.equal(parseDuration("1d2h"), 1560);
  assert.equal(parseDuration("1d1h1m"), 1501);
});

test("parseDuration rejects malformed input", () => {
  for (const bad of ["", "abc", "5x", "1h30", "h", "0m", "-5m", "30m garbage"]) {
    assert.throws(() => parseDuration(bad), undefined, `expected ${JSON.stringify(bad)} to be rejected`);
  }
});

test("parseTime accepts valid times and rejects invalid ones", () => {
  assert.equal(parseTime("00:00"), 0);
  assert.equal(parseTime("9:05"), 545);
  assert.equal(parseTime("23:59"), 1439);
  for (const bad of ["24:00", "12:60", "noon", "", "7"]) assert.throws(() => parseTime(bad));
});

test("stamps round-trip and weekdays are correct", () => {
  for (const t of ["2026-01-05T00:00", "2026-02-28T23:59", "2028-02-29T12:30"]) assert.equal(fromStamp(toStamp(t)), t);
  assert.equal(toStamp("2026-01-05T00:01") - toStamp("2026-01-04T23:59"), 2);
  assert.equal(weekdayOf(toStamp("2026-01-04T23:59")), 0);
  assert.equal(weekdayOf(toStamp("2026-01-05T00:00")), 1);
  assert.equal(weekdayOf(toStamp("2026-01-10T12:00")), 6);
});

test("daily task due exactly now runs tomorrow", () => {
  const { s } = clocked("2026-01-05T09:00");
  const id = s.add({ name: "report", rule: { type: "daily", at: "09:00" } });
  assert.equal(s.nextRun(id), "2026-01-06T09:00");
});

test("daily task wraps past midnight and month end", () => {
  const { s } = clocked("2026-02-28T23:30");
  const a = s.add({ name: "a", rule: { type: "daily", at: "00:10" } });
  const b = s.add({ name: "b", rule: { type: "daily", at: "23:31" } });
  assert.equal(s.nextRun(a), "2026-03-01T00:10");
  assert.equal(s.nextRun(b), "2026-02-28T23:31");
  const c = clocked("2026-12-31T23:59");
  const d = c.s.add({ name: "d", rule: { type: "daily", at: "00:00" } });
  assert.equal(c.s.nextRun(d), "2027-01-01T00:00");
});

test("weekly task later today runs today", () => {
  const { s } = clocked("2026-01-04T06:00");
  const id = s.add({ name: "sunday", rule: { type: "weekly", days: [0], at: "07:30" } });
  assert.equal(s.nextRun(id), "2026-01-04T07:30");
  const c = clocked("2026-01-07T11:59");
  const w = c.s.add({ name: "wed", rule: { type: "weekly", days: [5, 3], at: "12:00" } });
  assert.equal(c.s.nextRun(w), "2026-01-07T12:00");
});

test("weekly task whose time has passed waits for the next listed day", () => {
  const { s } = clocked("2026-01-05T09:00");
  const id = s.add({ name: "mon", rule: { type: "weekly", days: [1], at: "09:00" } });
  assert.equal(s.nextRun(id), "2026-01-12T09:00");
  const c = clocked("2026-01-10T20:00");
  const sun = c.s.add({ name: "sun", rule: { type: "weekly", days: [0], at: "08:00" } });
  assert.equal(c.s.nextRun(sun), "2026-01-11T08:00");
});

test("interval task stays aligned to its start time", () => {
  const c = clocked("2026-01-05T08:00");
  const id = c.s.add({ name: "poll", rule: { type: "interval", every: "15m", start: "2026-01-05T08:00" } });
  assert.equal(c.s.nextRun(id), "2026-01-05T08:15");
  assert.deepEqual(c.s.tick("2026-01-05T08:17"), [{ id, name: "poll", at: "2026-01-05T08:15" }]);
  assert.equal(c.s.nextRun(id), "2026-01-05T08:30");
  assert.equal(c.s.tick("2026-01-05T08:31").length, 1);
  assert.equal(c.s.nextRun(id), "2026-01-05T08:45");
});

test("interval task honours future and past start times", () => {
  const { s } = clocked("2026-01-05T08:00");
  const future = s.add({ name: "f", rule: { type: "interval", every: "1h30m", start: "2026-01-05T10:00" } });
  assert.equal(s.nextRun(future), "2026-01-05T10:00");
  const past = s.add({ name: "p", rule: { type: "interval", every: "1h7m", start: "2026-01-01T00:00" } });
  assert.equal(s.nextRun(past), "2026-01-05T08:58");
});

test("tick runs due tasks by priority, then time, then insertion order", () => {
  const { s } = clocked("2026-01-05T08:00");
  const add = (name, priority, time) => s.add({ name, priority, rule: { type: "daily", at: time } });
  add("a", 1, "09:00");
  add("b", 5, "09:30");
  add("c", 1, "08:30");
  add("d", 1, "09:00");
  add("e", 5, "09:00");
  add("f", 1, "09:00");
  add("g", 1, "09:00");
  s.add({ name: "h", rule: { type: "daily", at: "08:15" } });
  add("i", 1, "09:00");
  const order = s.tick("2026-01-05T10:00").map((r) => r.name);
  assert.deepEqual(order, ["e", "b", "c", "a", "d", "f", "g", "i", "h"]);
});

test("TaskQueue pops equal entries in insertion order", () => {
  const q = new TaskQueue();
  const labels = ["p", "q", "r", "s", "t", "u", "v"];
  for (const label of labels) q.push({ priority: 2, at: 100, label });
  q.push({ priority: 3, at: 500, label: "top" });
  q.push({ priority: 2, at: 50, label: "early" });
  assert.equal(q.size, 9);
  assert.deepEqual(q.drain().map((x) => x.label), ["top", "early", ...labels]);
  assert.equal(q.size, 0);
  assert.equal(q.pop(), undefined);
});

test("add does not mutate the caller's definition", () => {
  const { s } = clocked("2026-01-05T08:00");
  const def = { name: "shared", rule: { type: "weekly", days: [5, 1, 3], at: "09:00" } };
  const snapshot = structuredClone(def);
  const first = s.add(def);
  const second = s.add(def);
  assert.deepEqual(def, snapshot);
  assert.notEqual(first, second);
  assert.equal(s.nextRun(first), "2026-01-05T09:00");
  assert.deepEqual(s.tick("2026-01-05T09:00").map((r) => r.id), [first, second]);
});

test("tick does not re-run a task within the same minute", () => {
  const { s } = clocked("2026-01-05T08:00");
  const id = s.add({ name: "report", rule: { type: "daily", at: "09:00" } });
  assert.deepEqual(s.tick("2026-01-05T08:59"), []);
  assert.deepEqual(s.tick("2026-01-05T09:00"), [{ id, name: "report", at: "2026-01-05T09:00" }]);
  assert.deepEqual(s.tick("2026-01-05T09:00"), []);
  assert.equal(s.nextRun(id), "2026-01-06T09:00");
});

test("missed occurrences are coalesced and removed tasks stop", () => {
  const { s } = clocked("2026-01-05T08:00");
  const poll = s.add({ name: "poll", rule: { type: "interval", every: "10m", start: "2026-01-05T08:00" } });
  const gone = s.add({ name: "gone", rule: { type: "daily", at: "08:30" } });
  assert.equal(s.remove(gone), true);
  assert.equal(s.remove(gone), false);
  assert.equal(s.nextRun(gone), null);
  assert.deepEqual(s.tick("2026-01-05T09:05"), [{ id: poll, name: "poll", at: "2026-01-05T08:10" }]);
  assert.equal(s.nextRun(poll), "2026-01-05T09:10");
});

test("upcoming lists occurrences in a half-open window", () => {
  const { s } = clocked("2026-01-05T00:00");
  s.add({ name: "daily", rule: { type: "daily", at: "09:00" } });
  s.add({ name: "every6h", rule: { type: "interval", every: "6h", start: "2026-01-05T00:00" } });
  s.add({ name: "monwed", priority: 2, rule: { type: "weekly", days: [3, 1], at: "12:00" } });
  const got = s.upcoming("2026-01-05T09:00", "2026-01-07T12:00").map((r) => `${r.at} ${r.name}`);
  assert.deepEqual(got, [
    "2026-01-05T09:00 daily",
    "2026-01-05T12:00 monwed",
    "2026-01-05T12:00 every6h",
    "2026-01-05T18:00 every6h",
    "2026-01-06T00:00 every6h",
    "2026-01-06T06:00 every6h",
    "2026-01-06T09:00 daily",
    "2026-01-06T12:00 every6h",
    "2026-01-06T18:00 every6h",
    "2026-01-07T00:00 every6h",
    "2026-01-07T06:00 every6h",
    "2026-01-07T09:00 daily",
  ]);
});
