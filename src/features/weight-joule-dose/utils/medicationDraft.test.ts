import { calculateMedicationDose } from "../../../domain/medication/calculations";
import type { MedConfig } from "../../../state/settings";
import { changeUnit, medicationDraft, medicationFromDraft } from "./medicationDraft";
import { medicationHold } from "./medicationReview";

const sample: MedConfig = {
  id: "med_trial", enabled: true, name: "Synthetic",
  doseUnit: "mg", dosePerKg: 0.25, maxDose: 5, concentration: 25, concUnit: "mg",
};

describe("BIPM decimal prefixes, synthetic arithmetic only", () => {
  // Independent expected magnitudes from https://www.bipm.org/en/measurement-units/si-prefixes/
  test.each([
    ["ug", 250, 5000, 25000],
    ["mg", 0.25, 5, 25],
    ["g", 0.00025, 0.005, 0.025],
  ] as const)("preserves dose, cap, and volume for %s", (unit, dosePerKg, maxDose, concentration) => {
    const draft = changeUnit(medicationDraft(sample), "doseUnit", unit)!;
    const final = changeUnit(draft, "concUnit", unit)!;
    const med = medicationFromDraft(final)!;
    expect(med).toMatchObject({ doseUnit: unit, dosePerKg, maxDose, concUnit: unit, concentration });
    const result = calculateMedicationDose({ ...med, weightKg: 25 });
    expect(result).toMatchObject({ capped: true, finalDoseDisplay: maxDose });
    expect(result.ml).toBeCloseTo(0.2, 12);
    const restore = changeUnit(changeUnit(final, "concUnit", "mg")!, "doseUnit", "mg")!;
    expect(medicationFromDraft(restore)).toEqual(sample);
  });

  test("converts typed, unblurred values, including the cap, without changing strength", () => {
    const draft = { ...medicationDraft(sample), dosePerKg: "0,0125", maxDose: "3.25" };
    expect(changeUnit(draft, "doseUnit", "ug")).toMatchObject({ dosePerKg: "12,5", maxDose: "3250", concentration: "25", concUnit: "mg" });
    expect(changeUnit(draft, "concUnit", "g")).toMatchObject({ dosePerKg: "0,0125", maxDose: "3.25", concentration: "0,025", doseUnit: "mg" });
  });

  test("disallows incompatible concentration and requires independent re-entry across dimensions", () => {
    const draft = medicationDraft(sample);
    expect(changeUnit(draft, "concUnit", "IE")).toBeNull();
    const ie = changeUnit(draft, "doseUnit", "IE")!;
    expect(ie).toMatchObject({ doseUnit: "IE", concUnit: "IE", dosePerKg: "", maxDose: "", concentration: "" });
    expect(medicationFromDraft({ ...ie, dosePerKg: "1", concentration: "2" })).toBeNull();
    const typed = { ...ie, dosePerKg: "1", maxDose: "5", concentration: "2" };
    expect(calculateMedicationDose({ ...medicationFromDraft(typed)!, weightKg: 10 })).toMatchObject({ capped: true, ml: 2.5 });
    const mass = changeUnit(typed, "doseUnit", "mg")!;
    expect(mass).toMatchObject({ dosePerKg: "", maxDose: "", concentration: "", capRequired: true });
    expect(medicationFromDraft(mass)).toBeNull();
  });

  test.each(["", "0", "0,0", "-1", "0x10", "15,", "1 5", "Infinity"])("does not save or bypass invalid required amount %p", (value) => {
    for (const field of ["dosePerKg", "maxDose", "concentration"]) {
      const draft = { ...medicationDraft(sample), [field]: value };
      expect(medicationFromDraft(draft)).toBeNull();
      const changed = changeUnit(draft, field === "concentration" ? "concUnit" : "doseUnit", "g");
      if (changed) expect(medicationFromDraft(changed)).toBeNull();
    }
  });

  test("a new medicine has no assumed dose or strength", () => {
    const draft = medicationDraft();
    expect(draft).toMatchObject({ dosePerKg: "", concentration: "" });
    expect(medicationFromDraft({ ...draft, name: "Synthetic" })).toBeNull();
  });

  test.each(["heparin", "amiodarone", "ketamine", "fentanyl", "adrenaline_iv"])("a changed name cannot bypass held or divergent defaults for %s", (id) => {
    expect(medicationHold({ ...sample, id }, "da")).toBeTruthy();
  });

  test("supports dose-only arithmetic for unconfigured strength without inferring an mL amount", () => {
    const med: MedConfig = { id: "adrenaline_iv", name: "Adrenaline (IV)", enabled: true, dosePerKg: 0.01, doseUnit: "mg", maxDose: 1 };
    const converted = medicationFromDraft(changeUnit(medicationDraft(med), "doseUnit", "ug")!)!;
    expect(medicationHold(converted, "da")).toBeNull();
    expect(calculateMedicationDose({ ...converted, weightKg: 10 })).toMatchObject({ finalDoseDisplay: 100, ml: NaN });
  });
});

test("all nine dose and strength prefix pairs agree before, at and above a synthetic cap", () => {
  // 0.125 mg/kg, 2.5 mg maximum and 5 mg/mL. Express each quantity independently.
  for (const [doseUnit, dosePerKg, maxDose] of [
    ["ug", 125, 2500], ["mg", 0.125, 2.5], ["g", 0.000125, 0.0025],
  ] as const) {
    for (const [concUnit, concentration] of [["ug", 5000], ["mg", 5], ["g", 0.005]] as const) {
      for (const [weightKg, ml, capped] of [[12.5, 0.3125, false], [20, 0.5, false], [20.1, 0.5, true]] as const) {
        const result = calculateMedicationDose({ weightKg, doseUnit, dosePerKg, maxDose, concUnit, concentration });
        expect(result.ml).toBeCloseTo(ml, 12);
        expect(result.capped).toBe(capped);
      }
    }
  }
});
