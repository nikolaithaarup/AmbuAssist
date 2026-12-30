import type { MedConfig } from "../../state/settings";
import { validMedicationInputs } from "./calculations";

// The shipped configurations for these identifiers had a limit. A missing
// value is ambiguous after the old editor silently discarded invalid caps.
export function requiresCap(id: string): boolean {
  return ["ketamine", "adrenaline_iv", "amiodarone", "heparin"].includes(id);
}

export function validMedication(med: MedConfig): boolean {
  return !!med && typeof med.id === "string" && !!med.id.trim() &&
    typeof med.name === "string" && !!med.name.trim() &&
    typeof med.enabled === "boolean" &&
    (!requiresCap(med.id) || med.maxDose !== undefined) &&
    validMedicationInputs(med);
}

export function validateStoredMedications(meds: MedConfig[]): MedConfig[] {
  if (!Array.isArray(meds) || !meds.every(validMedication) ||
      new Set(meds.map((med) => med.id)).size !== meds.length) {
    throw new Error("Unusable medication settings");
  }
  return meds;
}
