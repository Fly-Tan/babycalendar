import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

/** Validate an IANA timezone name (e.g. "Asia/Kuala_Lumpur"), not "UTC+8". */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

function toWallClockDate(date: Date, daysToAdd: number): string {
  const target = new Date(date.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
  const year = target.getUTCFullYear();
  const month = String(target.getUTCMonth() + 1).padStart(2, "0");
  const day = String(target.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Return the exact UTC instants covering N calendar days in `timeZone`,
 * independent of the machine's local timezone.
 *
 * dayOffset: 0 = today in `timeZone`, 1 = tomorrow in `timeZone`, etc.
 */
export function getZonedDayRange(
  timeZone: string,
  dayOffset = 0,
  numDays = 1,
  now: Date = new Date()
): { start: Date; end: Date } {
  const localDate = formatInTimeZone(now, timeZone, "yyyy-MM-dd");
  const [year, month, day] = localDate.split("-").map(Number);
  const base = new Date(Date.UTC(year, month - 1, day));

  const start = fromZonedTime(`${toWallClockDate(base, dayOffset)}T00:00:00`, timeZone);
  // Next midnight minus 1ms (DST-safe: does not assume a fixed 24h day)
  const nextMidnight = fromZonedTime(
    `${toWallClockDate(base, dayOffset + numDays)}T00:00:00`,
    timeZone
  );
  const end = new Date(nextMidnight.getTime() - 1);

  return { start, end };
}

/**
 * Parse a Google Calendar event start/end value.
 * Date-only values ("2026-12-21") are wall-clock dates in `timeZone`, not UTC instants.
 */
export function parseEventDate(value: string, timeZone: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return fromZonedTime(`${value}T00:00:00`, timeZone);
  }
  return new Date(value);
}
