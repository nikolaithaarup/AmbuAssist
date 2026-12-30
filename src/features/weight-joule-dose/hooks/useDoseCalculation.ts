import { useMemo } from "react";
import { calculateMedicationDose } from "../../../domain/medication/calculations";
import type { Language, MedConfig } from "../../../state/settings";
import { medicationHold } from "../utils/medicationReview";

// Confirmations belong only to the current calculation and never enter storage.
export function useDoseCalculation(weightKg: number, med: MedConfig, lang: Language, confirmed: boolean) {
  return useMemo(() => {
    const hold = medicationHold(med, lang);
    const result = !hold && confirmed && med.enabled === true
      ? calculateMedicationDose({ ...med, weightKg })
      : null;
    return { hold, result };
  }, [weightKg, med, lang, confirmed]);
}
