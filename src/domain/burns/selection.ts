import { getBurnZones } from "./calculations";
import type { BurnAgeGroup } from "./constants";

export type ZoneFractions = Partial<Record<string, number>>;

/** Existing whole-zone estimates, scaled by a rough quarter-zone selection. */
export function estimateFractionalTbsa(age: BurnAgeGroup, fractions: ZoneFractions): number {
  return getBurnZones(age).reduce((total, zone) => {
    const fraction = fractions[zone.id] ?? 0;
    return total + zone.percent * ([0.25, 0.5, 0.75, 1].includes(fraction) ? fraction : 0);
  }, 0);
}

/** Blank and malformed input are distinct from a legitimate zero. */
export function parseBurnNumber(raw: string, maximum: number, allowZero = false): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n <= maximum && (allowZero ? n >= 0 : n > 0) ? n : null;
}
