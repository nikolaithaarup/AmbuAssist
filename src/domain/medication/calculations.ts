import { convertDose, isDoseUnit, isPositive, type DoseUnit } from "./units";

export type MedicationCalculationInput = {
  weightKg: number;
  dosePerKg: number;
  doseUnit: DoseUnit;
  // Only deliberate absence means no configured limit / no volume.
  maxDose?: number;
  concentration?: number;
  concUnit?: DoseUnit;
};

export type MedicationCalculationResult = {
  rawDoseDisplay: number;
  finalDoseDisplay: number;
  capped: boolean;
  ml: number;
};

export function validMedicationInputs({
  dosePerKg, doseUnit, maxDose, concentration, concUnit,
}: Omit<MedicationCalculationInput, "weightKg">): boolean {
  if (!isDoseUnit(doseUnit) || !isPositive(dosePerKg)) return false;
  if (maxDose !== undefined && !isPositive(maxDose)) return false;
  if (concUnit !== undefined && (!isDoseUnit(concUnit) || (doseUnit === "IE") !== (concUnit === "IE"))) return false;
  return concentration === undefined || (isPositive(concentration) && isDoseUnit(concUnit));
}

// Arithmetic only. The caller must separately check the indication, order,
// preparation, applicability of any limit and previous administrations.
export function calculateMedicationDose(input: MedicationCalculationInput): MedicationCalculationResult {
  const invalid = { rawDoseDisplay: NaN, finalDoseDisplay: NaN, capped: false, ml: NaN };
  const { weightKg, dosePerKg, doseUnit, maxDose, concentration, concUnit } = input;
  if (!isPositive(weightKg) || !validMedicationInputs(input)) return invalid;

  // Cap in the unit of the dose. This also applies to IE without a mass conversion.
  // Suppress binary multiplication noise at an exact decimal cap (e.g.
  // 0.1 × 3). The editor supports up to 12 significant decimal digits.
  const rawDoseDisplay = Number((weightKg * dosePerKg).toPrecision(14));
  if (!isPositive(rawDoseDisplay)) return invalid;
  const capped = maxDose !== undefined && rawDoseDisplay > maxDose;
  const finalDoseDisplay = capped ? maxDose : rawDoseDisplay;
  let ml = NaN;
  if (concentration !== undefined && concUnit !== undefined) {
    const numerator = doseUnit === concUnit ? finalDoseDisplay : convertDose(finalDoseDisplay, doseUnit, concUnit);
    ml = numerator / concentration;
    if (!isPositive(ml)) return invalid;
  }
  return { rawDoseDisplay, finalDoseDisplay, capped, ml };
}
