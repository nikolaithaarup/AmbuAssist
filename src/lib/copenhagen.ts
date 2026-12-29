export const COPENHAGEN_ZONE = "Europe/Copenhagen";

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: COPENHAGEN_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

// Use calendar fields directly. Never parse a localized string in the device zone.
export function copenhagenParts(now: Date) {
  const fields = Object.fromEntries(clock.formatToParts(now).map(({ type, value }) => [type, value]));
  return { year: fields.year, month: fields.month, day: fields.day, hour: Number(fields.hour) };
}

export function copenhagenDay(now = new Date()) {
  const { year, month, day } = copenhagenParts(now);
  return `${year}-${month}-${day}`;
}
