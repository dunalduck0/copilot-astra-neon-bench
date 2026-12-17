import { dayStart, minuteOfDay, MINUTES_PER_DAY, parseDuration, parseTime, toStamp, weekdayOf } from "./time.mjs";

/**
 * Validate a rule and convert it to minutes.
 *   { type: "daily", at: "09:00" }
 *   { type: "weekly", days: [1, 3], at: "09:00" }   // 0 = Sunday
 *   { type: "interval", every: "15m", start: "2026-01-05T08:00" }
 */
export function compileRule(rule) {
  if (!rule || typeof rule !== "object") throw new Error("rule is required");
  switch (rule.type) {
    case "daily":
      return { type: "daily", at: parseTime(rule.at) };
    case "weekly": {
      if (!Array.isArray(rule.days) || rule.days.length === 0) throw new Error("weekly rule needs days");
      for (const d of rule.days) {
        if (!Number.isInteger(d) || d < 0 || d > 6) throw new Error(`invalid weekday: ${d}`);
      }
      return { type: "weekly", days: [...new Set(rule.days)].sort((a, b) => a - b), at: parseTime(rule.at) };
    }
    case "interval":
      return { type: "interval", every: parseDuration(rule.every), start: toStamp(rule.start) };
    default:
      throw new Error(`unknown rule type: ${rule.type}`);
  }
}

/** The first occurrence of a compiled rule strictly after `after` (a stamp). */
export function nextOccurrence(rule, after) {
  switch (rule.type) {
    case "daily": {
      const today = dayStart(after) + rule.at;
      return rule.at <= minuteOfDay(after) ? today + MINUTES_PER_DAY : today;
    }
    case "weekly": {
      for (let i = 0; i <= 7; i++) {
        const day = dayStart(after) + i * MINUTES_PER_DAY;
        if (day + rule.at > after && rule.days.includes(weekdayOf(day))) return day + rule.at;
      }
      throw new Error("unreachable");
    }
    case "interval":
      if (after < rule.start) return rule.start;
      return rule.start + (Math.floor((after - rule.start) / rule.every) + 1) * rule.every;
    default:
      throw new Error(`unknown rule type: ${rule.type}`);
  }
}
