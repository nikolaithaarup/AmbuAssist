import {
  calculateMedicationDose,
  type MedicationCalculationInput,
} from "./calculations";

function input(
  overrides: Partial<MedicationCalculationInput>,
): MedicationCalculationInput {
  return {
    weightKg: 20,
    dosePerKg: 0.25,
    doseUnit: "mg",
    maxDose: undefined,
    concentration: undefined,
    concUnit: "mg",
    ...overrides,
  };
}

describe("medication dose calculations", () => {
  test.each([
    [20, 0.25, "mg", 5],
    [10, 1, "ug", 10],
    [2, 0.5, "g", 1],
  ] as const)(
    "calculates %s kg × %s %s/kg in the configured display unit",
    (weightKg, dosePerKg, doseUnit, expected) => {
      const result = calculateMedicationDose(
        input({ weightKg, dosePerKg, doseUnit, concUnit: doseUnit }),
      );
      expect(result.rawDoseDisplay).toBe(expected);
      expect(result.finalDoseDisplay).toBe(expected);
      expect(result.capped).toBe(false);
    },
  );

  test.each([
    [20, 0.25, 5, 5, false],
    [3, 0.1, 0.3, 0.3, false],
    [120, 0.25, 25, 25, true],

  ])(
    "applies the existing maximum-dose behavior",
    (weightKg, dosePerKg, maxDose, expectedDose, expectedCapped) => {
      const result = calculateMedicationDose(
        input({ weightKg, dosePerKg, maxDose }),
      );
      expect(result.finalDoseDisplay).toBe(expectedDose);
      expect(result.capped).toBe(expectedCapped);
    },
  );

  test.each([
    [5, "mg", 25, "mg", 0.2],
    [10, "ug", 50, "ug", 0.2],
    [1, "g", 500, "mg", 2],
  ] as const)(
    "calculates volume across compatible mass units",
    (dose, doseUnit, concentration, concUnit, expectedMl) => {
      const result = calculateMedicationDose(
        input({
          weightKg: 1,
          dosePerKg: dose,
          doseUnit,
          concentration,
          concUnit,
        }),
      );
      expect(result.ml).toBeCloseTo(expectedMl);
    },
  );

  test("calculates and caps IE without mass conversion", () => {
    expect(
      calculateMedicationDose(
        input({
          weightKg: 80,
          dosePerKg: 100,
          doseUnit: "IE",
          maxDose: 10000,
          concentration: 1000,
          concUnit: "IE",
        }),
      ),
    ).toEqual({
      rawDoseDisplay: 8000,
      finalDoseDisplay: 8000,
      capped: false,
      ml: 8,
    });

    expect(
      calculateMedicationDose(
        input({
          weightKg: 120,
          dosePerKg: 100,
          doseUnit: "IE",
          maxDose: 10000,
          concentration: 1000,
          concUnit: "IE",
        }),
      ),
    ).toEqual({
      rawDoseDisplay: 12000,
      finalDoseDisplay: 10000,
      capped: true,
      ml: 10,
    });
  });

  test.each([
    { weightKg: NaN },
    { weightKg: 0 },
    { weightKg: -1 },
    { dosePerKg: 0 },
    { dosePerKg: -1 },
    { maxDose: 0 },
    { maxDose: -1 },
    { maxDose: Infinity },
    { maxDose: NaN },
    { weightKg: Number.MAX_VALUE, dosePerKg: 2 },
    { weightKg: Number.MIN_VALUE, dosePerKg: 0.1 },
    { concentration: Number.MIN_VALUE },
    { concentration: 10, concUnit: undefined },
    { weightKg: Infinity },
    { dosePerKg: NaN },
    { dosePerKg: Infinity },
  ])("blocks the complete result for invalid dosing input: %o", (override) => {
    const result = calculateMedicationDose(input(override));
    expect(result.rawDoseDisplay).toBeNaN();
    expect(result.finalDoseDisplay).toBeNaN();
    expect(result.capped).toBe(false);
    expect(result.ml).toBeNaN();
  });

  test.each([0, -1, NaN, Infinity])(
    "rejects invalid concentration %s without manufacturing a dose",
    (concentration) => {
      const result = calculateMedicationDose(input({ concentration }));
      expect(result.finalDoseDisplay).toBeNaN();
      expect(result.ml).toBeNaN();
    },
  );

  test("requires IE concentration units for an IE volume", () => {
    const result = calculateMedicationDose(
      input({
        weightKg: 80,
        dosePerKg: 100,
        doseUnit: "IE",
        concentration: 1000,
        concUnit: "mg",
      }),
    );
    expect(result.finalDoseDisplay).toBeNaN();
    expect(result.ml).toBeNaN();
  });
});
