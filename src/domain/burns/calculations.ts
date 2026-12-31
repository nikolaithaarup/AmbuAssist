import {
  ADULT_BURN_ZONES,
  ADULT_FLUID_THRESHOLD_PERCENT,
  CHILD_BURN_ZONES,
  CHILD_FLUID_THRESHOLD_PERCENT,
  MODIFIED_PARKLAND_ML_PER_KG_PERCENT,
  type BurnAgeGroup,
  type BurnZone,
} from "./constants";

export function getBurnZones(ageGroup: BurnAgeGroup): BurnZone[] {
  return ageGroup === "adult" ? ADULT_BURN_ZONES : CHILD_BURN_ZONES;
}

export function calculateTbsa(
  ageGroup: BurnAgeGroup,
  selectedZoneIds: string[],
): number {
  return getBurnZones(ageGroup)
    .filter((zone) => selectedZoneIds.includes(zone.id))
    .reduce((sum, zone) => sum + zone.percent, 0);
}

export function isBurnFluidRelevant(
  ageGroup: BurnAgeGroup,
  tbsaPercent: number,
): boolean {
  return ageGroup === "adult"
    ? tbsaPercent >= ADULT_FLUID_THRESHOLD_PERCENT
    : tbsaPercent >= CHILD_FLUID_THRESHOLD_PERCENT;
}

export type BurnFluidCalculation = {
  modifiedParklandTotal: number;
  firstEightHours: number;
  nextSixteenHours: number;
  firstHourRate: number;
  laterHourRate: number;
};

export function calculateBurnFluids(
  patientWeightKg: number,
  tbsaPercent: number,
): BurnFluidCalculation | null {
  if(!Number.isFinite(patientWeightKg) || patientWeightKg<=0 || patientWeightKg>500 ||
     !Number.isFinite(tbsaPercent) || tbsaPercent<=0 || tbsaPercent>100) return null;
  const modifiedParklandTotal =
    patientWeightKg * tbsaPercent * MODIFIED_PARKLAND_ML_PER_KG_PERCENT;
  if(modifiedParklandTotal<=0) return null;
  const firstEightHours = modifiedParklandTotal / 2;
  const nextSixteenHours = modifiedParklandTotal / 2;
  const firstHourRate = firstEightHours / 8;
  const laterHourRate = nextSixteenHours / 16;

  return {
    modifiedParklandTotal,
    firstEightHours,
    nextSixteenHours,
    firstHourRate,
    laterHourRate,
  };
}

// RH pocket card p.2 (marked 2024). Only the nominal adult 24-hour
// arithmetic is in scope. Never expose a schedule, a catch-up rate,
// paediatric requirements or a judgement that fluid is unnecessary.
export function adultBurnEstimateMl(
  ageGroup: BurnAgeGroup,
  weightKg: number | null,
  tbsa: number | null,
): number | null {
  if (
    ageGroup !== "adult" || weightKg === null || tbsa === null ||
    !isBurnFluidRelevant(ageGroup, tbsa)
  ) return null;
  return calculateBurnFluids(weightKg, tbsa)?.modifiedParklandTotal ?? null;
}
