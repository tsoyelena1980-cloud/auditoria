export type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

export function getZonedParts(date: Date, timeZone: string): ZonedParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const map: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  let hour = Number(map.hour);
  let day = Number(map.day);
  if (hour === 24) hour = 0;
  return {
    year: Number(map.year),
    month: Number(map.month),
    day,
    hour,
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

export function addCalendarDays(parts: Pick<ZonedParts, "year" | "month" | "day">, days: number) {
  const utc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return {
    year: utc.getUTCFullYear(),
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
  };
}

/** Wall-clock time in `timeZone` → UTC instant. Correct for zones without DST and re-checked twice for the rest. */
export function zonedToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
) {
  const target = Date.UTC(year, month - 1, day, hour, minute, 0);
  let utc = target;
  for (let i = 0; i < 3; i += 1) {
    const parts = getZonedParts(new Date(utc), timeZone);
    const got = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    const diff = got - target;
    if (diff === 0) break;
    utc -= diff;
  }
  return new Date(utc);
}

export function startOfZonedDay(date: Date, timeZone: string, dayOffset = 0) {
  const parts = getZonedParts(date, timeZone);
  const shifted = addCalendarDays(parts, dayOffset);
  return zonedToUtc(shifted.year, shifted.month, shifted.day, 0, 0, timeZone);
}

export function computeReminderSendAt(startAt: Date, reminderHour: number, timeZone: string) {
  const parts = getZonedParts(startAt, timeZone);
  const prev = addCalendarDays(parts, -1);
  const hour = Math.min(23, Math.max(0, reminderHour));
  return zonedToUtc(prev.year, prev.month, prev.day, hour, 0, timeZone);
}

export function toDatetimeLocalValue(date: Date, timeZone: string) {
  const p = getZonedParts(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

export function fromDatetimeLocalValue(value: string, timeZone: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) throw new Error("Укажите дату и время");
  const [, y, m, d, h, min] = match;
  return zonedToUtc(Number(y), Number(m), Number(d), Number(h), Number(min), timeZone);
}

export function sameInstant(a: Date, b: Date) {
  return a.getTime() === b.getTime();
}
