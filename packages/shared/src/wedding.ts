export function countdownParts(
  targetDate: string,
  now: Date,
  timeZone: string,
): { days: number; hours: number; minutes: number; seconds: number } {
  const target = zonedMidnightUtc(targetDate, timeZone);
  let remaining = target - now.getTime();
  if (remaining < 0) remaining = 0;
  const days = Math.floor(remaining / 86_400_000);
  remaining %= 86_400_000;
  const hours = Math.floor(remaining / 3_600_000);
  remaining %= 3_600_000;
  const minutes = Math.floor(remaining / 60_000);
  const seconds = Math.floor(remaining / 1000) % 60;
  return { days, hours, minutes, seconds };
}

function zonedMidnightUtc(date: string, timeZone: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const guess = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, 0, 0, 0);
  const offset = timeZoneOffsetMs(new Date(guess), timeZone);
  const adjusted = guess - offset;
  const secondOffset = timeZoneOffsetMs(new Date(adjusted), timeZone);
  return guess - secondOffset;
}

function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const hour = read("hour") === 24 ? 0 : read("hour");
  const asUtc = Date.UTC(read("year"), read("month") - 1, read("day"), hour, read("minute"), read("second"));
  return asUtc - date.getTime();
}

export function daysUntil(targetDate: string, now: Date, timeZone: string): number {
  const today = zonedYmd(now, timeZone);
  const start = Date.UTC(today.year, today.month - 1, today.day);
  const [year, month, day] = targetDate.split("-").map(Number);
  const end = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1);
  return Math.round((end - start) / 86_400_000);
}

export function weddingMilestone(daysRemaining: number): string | null {
  if (daysRemaining === 0) return "Hoy es el día";
  if (daysRemaining === 7) return "Queda una semana";
  if (daysRemaining === 30) return "Queda un mes";
  if (daysRemaining === 100) return "Quedan 100 días";
  return null;
}

export function zonedYmd(now: Date, timeZone: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { year: read("year"), month: read("month"), day: read("day") };
}
