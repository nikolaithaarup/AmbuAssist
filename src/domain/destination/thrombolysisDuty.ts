import { copenhagenParts } from "../../lib/copenhagen";

const HANDOVER_HOUR = 8;

export function getThrombolysisDuty(now: Date) {
  const { year, month, day, hour } = copenhagenParts(now);

  // Calendar arithmetic, not elapsed 24-hour periods. A 31st and the next
  // 1st are both odd, and the spring/autumn shifts last 23/25 hours.
  const dutyDay = Number(day) - (hour < HANDOVER_HOUR ? 1 : 0);
  const dutyDate = new Date(Date.UTC(Number(year), Number(month) - 1, dutyDay));
  const hospitalCode = dutyDate.getUTCDate() % 2 === 1 ? "RH" : "BBH";

  // Resolve the UTC offset on the *handover date*, after any overnight DST
  // change. Both 08:00 UTC and 08:00 Copenhagen are after that transition.
  const probe = Date.UTC(Number(year), Number(month) - 1, dutyDay + 1, HANDOVER_HOUR);
  const offsetHours = copenhagenParts(new Date(probe)).hour - HANDOVER_HOUR;
  const switchAt = new Date(probe - offsetHours * 3_600_000);
  return { hospitalCode, switchAt } as const;
}
