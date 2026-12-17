// Timezone-free minute arithmetic. A "stamp" is a whole number of minutes since
// 1970-01-01T00:00 (a Thursday). Times are written as "YYYY-MM-DDTHH:MM".

export const MINUTES_PER_DAY = 24 * 60;

const UNIT_MINUTES = { d: MINUTES_PER_DAY, h: 60, m: 1 };

const mod = (a, n) => ((a % n) + n) % n;

/** "HH:MM" (or "H:MM") -> minute of the day, 0..1439. */
export function parseTime(text) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(text).trim());
  if (!m) throw new Error(`invalid time of day: ${text}`);
  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (hours > 23 || minutes > 59) throw new Error(`invalid time of day: ${text}`);
  return hours * 60 + minutes;
}

/** "90m", "2h", "1d", "1h30m", "1d2h" -> minutes (must be > 0). */
export function parseDuration(text) {
  const s = String(text).trim();
  if (!/^(\d+[dhm])+$/.test(s)) throw new Error(`invalid duration: ${text}`);
  let total = 0;
  for (const [, n, unit] of s.matchAll(/(\d+)([dhm])/g)) total += Number(n) * UNIT_MINUTES[unit];
  if (total <= 0) throw new Error(`duration must be positive: ${text}`);
  return total;
}

/** "YYYY-MM-DDTHH:MM" -> stamp. */
export function toStamp(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(text));
  if (!m) throw new Error(`invalid date-time: ${text}`);
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  if (fromStamp(ms / 60_000) !== text) throw new Error(`invalid date-time: ${text}`);
  return ms / 60_000;
}

/** stamp -> "YYYY-MM-DDTHH:MM". */
export function fromStamp(stamp) {
  return new Date(stamp * 60_000).toISOString().slice(0, 16);
}

export function dayStart(stamp) {
  return stamp - mod(stamp, MINUTES_PER_DAY);
}

export function minuteOfDay(stamp) {
  return mod(stamp, MINUTES_PER_DAY);
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekdayOf(stamp) {
  return mod(Math.floor(stamp / MINUTES_PER_DAY) + 4, 7);
}
