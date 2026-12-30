import { useMemo } from "react";
import type { AppSettings } from "../../../state/settings";
import { toNum } from "../utils/parsing";
import { canEstimateWeightFromAge, parseAgeYears } from "../utils/ageRuler";

export function useWeightCalculation(
  ageYears: string,
  weightKgOverride: string,
  _settings: AppSettings,
) {
  return useMemo(() => {
    const years = parseAgeYears(ageYears);
    const estKg = canEstimateWeightFromAge(years) ? years * 2 + 8 : NaN;
    const measured = toNum(weightKgOverride);
    const hasEntry = weightKgOverride !== "";
    const invalidWeight = hasEntry && !(Number.isFinite(measured) && measured > 0);
    const weightKg = invalidWeight ? NaN : hasEntry ? measured : estKg;
    const estimated = !hasEntry && Number.isFinite(estKg);
    return { estKg, weightKg, estimated, invalidWeight };
  }, [ageYears, weightKgOverride]);
}
