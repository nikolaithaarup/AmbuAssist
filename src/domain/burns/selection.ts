import { getBurnZones } from "./calculations";
import type { BurnAgeGroup } from "./constants";

export type ZoneFractions = Partial<Record<string, number>>;

const quarter = (value: number | undefined): number =>
  value !== undefined && [0, 0.25, 0.5, 0.75, 1].includes(value) ? value : 0;
export type BurnSurface = "front" | "back";
export const isTwoSidedZone = (id: string) => ["head", "leftArm", "rightArm", "leftLeg", "rightLeg"].includes(id);

/** Front and back each represent half of an existing whole-region estimate. */
export function getBurnSurfaceFraction(fractions: ZoneFractions, id: string, side: BurnSurface): number {
  return quarter(fractions[id + ":" + side] ?? fractions[id]);
}

export function getBurnZoneFraction(fractions: ZoneFractions, id: string): number {
  if (!isTwoSidedZone(id)) return quarter(fractions[id]);
  return (getBurnSurfaceFraction(fractions, id, "front") + getBurnSurfaceFraction(fractions, id, "back")) / 2;
}

export function setBurnSurfaceFraction(fractions: ZoneFractions, id: string, side: BurnSurface, value: number): ZoneFractions {
  if (!isTwoSidedZone(id)) return fractions;
  const front = side === "front" ? quarter(value) : getBurnSurfaceFraction(fractions, id, "front");
  const back = side === "back" ? quarter(value) : getBurnSurfaceFraction(fractions, id, "back");
  const next = { ...fractions, [id + ":front"]: front, [id + ":back"]: back };
  delete next[id];
  return next;
}

/** Whole-region shortcuts set both surfaces, never add to them. */
export function setWholeBurnZoneFraction(fractions: ZoneFractions, id: string, value: number): ZoneFractions {
  const next = { ...fractions, [id]: quarter(value) };
  delete next[id + ":front"];
  delete next[id + ":back"];
  return next;
}

/** Existing region totals, with independent quarter selections per surface. */
export function estimateFractionalTbsa(age: BurnAgeGroup, fractions: ZoneFractions): number {
  return getBurnZones(age).reduce((total, zone) => {
    return total + zone.percent * getBurnZoneFraction(fractions, zone.id);
  }, 0);
}

/** Blank and malformed input are distinct from a legitimate zero. */
export function parseBurnNumber(raw: string, maximum: number, allowZero = false): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,3})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n <= maximum && (allowZero ? n >= 0 : n > 0) ? n : null;
}
