import { compileRule, nextOccurrence } from "./recurrence.mjs";
import { TaskQueue } from "./queue.mjs";
import { fromStamp, toStamp } from "./time.mjs";

const MAX_UPCOMING = 10_000;

function systemNow() {
  return fromStamp(Math.floor(Date.now() / 60_000));
}

/**
 * createScheduler({ now }) where now() returns the current time as "YYYY-MM-DDTHH:MM".
 */
export function createScheduler({ now = systemNow } = {}) {
  const tasks = new Map();
  let nextId = 1;

  return {
    /** def: { name, rule, priority = 0 }. Returns the new task id. */
    add(def) {
      const compiled = compileRule(def.rule);
      const id = nextId++;
      Object.assign(def, { id, priority: def.priority ?? 0 });
      tasks.set(id, { def, compiled, next: nextOccurrence(compiled, toStamp(now())) });
      return id;
    },

    remove(id) {
      return tasks.delete(id);
    },

    /** Next scheduled run as "YYYY-MM-DDTHH:MM", or null for unknown ids. */
    nextRun(id) {
      const task = tasks.get(id);
      return task ? fromStamp(task.next) : null;
    },

    /**
     * Run everything that is due at `at` (default now()). Each due task runs once, even if it
     * missed several occurrences, and is then rescheduled to its next occurrence after `at`.
     * Returns [{ id, name, at }] in run order: priority (high first), scheduled time, then
     * the order tasks were added.
     */
    tick(at = now()) {
      const t = toStamp(at);
      const queue = new TaskQueue();
      for (const [id, task] of tasks) {
        if (task.next <= t) queue.push({ id, name: task.def.name, priority: task.def.priority, at: task.next });
      }
      const runs = queue.drain();
      for (const run of runs) {
        const task = tasks.get(run.id);
        task.next = nextOccurrence(task.compiled, t);
      }
      return runs.map(({ id, name, at: when }) => ({ id, name, at: fromStamp(when) }));
    },

    /**
     * All occurrences in the half-open window [from, to), sorted by time, then priority
     * (high first), then the order tasks were added. Returns [{ id, name, at }].
     */
    upcoming(from, to) {
      const start = toStamp(from);
      const end = toStamp(to);
      const out = [];
      for (const [id, task] of tasks) {
        let s = nextOccurrence(task.compiled, start - 1);
        for (let n = 0; s < end && n < MAX_UPCOMING; n++) {
          out.push({ id, name: task.def.name, priority: task.def.priority, at: s });
          s = nextOccurrence(task.compiled, s);
        }
      }
      out.sort((a, b) => a.at - b.at || b.priority - a.priority || a.id - b.id);
      return out.map(({ id, name, at }) => ({ id, name, at: fromStamp(at) }));
    },
  };
}
