import { convertDose } from "../../../domain/medication/units";
import type { DoseUnit, MedConfig } from "../../../state/settings";
import type { Translate } from "../types";

const UNITS: DoseUnit[] = ["ug", "mg", "g", "IE"];

export function nextUnit(unit: DoseUnit): DoseUnit {
  const index = UNITS.indexOf(unit);
  return UNITS[(index + 1) % UNITS.length];
}

export function nextMassUnit(unit: DoseUnit): DoseUnit {
  return unit === "IE" ? "IE" : unit === "g" ? "ug" : nextUnit(unit);
}

export function tOr(t: Translate, key: string, fallback: string): string {
  const value = t(key);
  return value === key ? fallback : value;
}

export function newMed(): MedConfig {
  return {
    id: `med_${Math.random().toString(16).slice(2)}`,
    name: "",
    enabled: true,
    dosePerKg: 0.1,
    doseUnit: "mg",
    maxDose: undefined,
    concentration: undefined,
    concUnit: "mg",
  };
}

// Mass units preserve the physical quantity. IE is not a mass unit: crossing
// that boundary requires entering a new dose and concentration, not conversion.
export function changeDoseUnit(med: MedConfig, next: DoseUnit): MedConfig {
  if (med.doseUnit === next) return med;
  if (med.doseUnit === "IE" || next === "IE") {
    return { ...med, doseUnit: next, dosePerKg: 0, maxDose: undefined,
      concUnit: next, concentration: undefined };
  }
  return { ...med, doseUnit: next,
    dosePerKg: convertDose(med.dosePerKg, med.doseUnit, next),
    maxDose: med.maxDose === undefined ? undefined : convertDose(med.maxDose, med.doseUnit, next),
    concUnit: med.concUnit ?? med.doseUnit };
}
export function changeConcentrationUnit(med: MedConfig, next: DoseUnit): MedConfig {
  const previous = med.concUnit ?? med.doseUnit;
  if (previous === next) return med;
  const concentration = med.concentration === undefined || previous === "IE" || next === "IE"
    ? undefined : convertDose(med.concentration, previous, next);
  return { ...med, concUnit: next, concentration };
}

// Older saved relabelled values may have a concentration in the wrong dimension.
// Let the user choose a compatible mass unit directly, without changing the dose.
export function nextConcentrationUnit(med: MedConfig): DoseUnit {
  const current = med.concUnit ?? med.doseUnit;
  if (med.doseUnit === "IE") return "IE";
  return current === "IE" ? med.doseUnit : nextMassUnit(current);
}
