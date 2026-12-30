import { convertDose, isPositive, type DoseUnit } from "../../../domain/medication/units";
import { requiresCap, validMedication } from "../../../domain/medication/validation";
import type { MedConfig } from "../../../state/settings";
import { fmtNum } from "./formatting";
import { toNum } from "./parsing";

export type MedicationDraft = Pick<MedConfig, "id" | "name" | "enabled" | "doseUnit"> & {
  dosePerKg: string;
  maxDose: string;
  concentration: string;
  concUnit: DoseUnit;
  capRequired: boolean;
  concentrationRequired: boolean;
  reenter: boolean;
};

export function medicationDraft(med?: MedConfig): MedicationDraft {
  if (med && !validMedication(med)) throw new Error("Unusable medication settings");
  return {
    id: med?.id ?? `med_${Math.random().toString(16).slice(2)}`,
    enabled: med?.enabled ?? true,
    name: med?.name ?? "",
    doseUnit: med?.doseUnit ?? "mg",
    dosePerKg: med ? fmtNum(med.dosePerKg) : "",
    maxDose: med?.maxDose === undefined ? "" : fmtNum(med.maxDose),
    concentration: med?.concentration === undefined ? "" : fmtNum(med.concentration),
    // A unit is needed for an empty input. Never infer one for a stored value.
    concUnit: med?.concUnit ?? med?.doseUnit ?? "mg",
    capRequired: !!med && (med.maxDose !== undefined || requiresCap(med.id)),
    concentrationRequired: !med || med.concentration !== undefined,
    reenter: false,
  };
}

function converted(text: string, from: DoseUnit, to: DoseUnit): string | null {
  if (text === "") return "";
  const result = convertDose(toNum(text), from, to);
  return isPositive(result) && toNum(fmtNum(result)) === result ? fmtNum(result) : null;
}

// Unit labels and all dependent text change in one state transition, including
// unblurred edits. A malformed field prevents a partial mass conversion.
export function changeUnit(
  draft: MedicationDraft,
  field: "doseUnit" | "concUnit",
  next: DoseUnit,
): MedicationDraft | null {
  const previous = draft[field];
  if (previous === next) return draft;
  if (previous === "IE" || next === "IE") {
    if (field !== "doseUnit") return null;
    return {
      ...draft, doseUnit: next, concUnit: next,
      dosePerKg: "", maxDose: "", concentration: "",
      capRequired: draft.capRequired || draft.maxDose !== "",
      concentrationRequired: true, reenter: true,
    };
  }
  if (field === "concUnit") {
    const concentration = converted(draft.concentration, previous, next);
    return concentration === null ? null : { ...draft, concUnit: next, concentration };
  }
  const dosePerKg = converted(draft.dosePerKg, previous, next);
  const maxDose = converted(draft.maxDose, previous, next);
  return dosePerKg === null || maxDose === null ? null : { ...draft, doseUnit: next, dosePerKg, maxDose };
}

export function medicationFromDraft(draft: MedicationDraft): MedConfig | null {
  const med: MedConfig = {
    id: draft.id, name: draft.name.trim(), enabled: draft.enabled,
    doseUnit: draft.doseUnit, concUnit: draft.concUnit, dosePerKg: toNum(draft.dosePerKg),
    maxDose: draft.maxDose === "" && !draft.capRequired ? undefined : toNum(draft.maxDose),
    concentration: draft.concentration === "" && !draft.concentrationRequired ? undefined : toNum(draft.concentration),
  };
  return validMedication(med) ? med : null;
}
