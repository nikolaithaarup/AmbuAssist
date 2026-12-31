import { nextUnit, nextMassUnit, nextConcentrationUnit, tOr, newMed, changeDoseUnit, changeConcentrationUnit } from "./stateHelpers";

describe("weight/joule/dose state helpers", () => {
  test.each([
    ["ug", "mg"],
    ["mg", "g"],
    ["g", "IE"],
    ["IE", "ug"],
  ] as const)("cycles %s to %s", (unit, expected) => {
    expect(nextUnit(unit)).toBe(expected);
  });

  test("uses translated text or the existing fallback", () => {
    expect(tOr((key) => (key === "known" ? "Translated" : key), "known", "Fallback")).toBe("Translated");
    expect(tOr((key) => key, "missing", "Fallback")).toBe("Fallback");
  });
});

test("unit changes preserve dose and maximum mass, and separately preserve concentration mass", () => {
  const med = {...newMed(), dosePerKg: 0.1, maxDose: 5, concentration: 2, doseUnit: "mg" as const, concUnit: "mg" as const};
  const grams = changeDoseUnit(med, "g");
  expect(grams.dosePerKg).toBeCloseTo(0.0001);
  expect(grams.maxDose).toBeCloseTo(0.005);
  expect(grams.concentration).toBe(2);
  expect(grams.concUnit).toBe("mg");
  expect(changeDoseUnit(grams,"ug").dosePerKg).toBeCloseTo(100);
  expect(changeConcentrationUnit(grams,"ug").concentration).toBeCloseTo(2000);
  expect(changeDoseUnit(grams,"IE")).toMatchObject({dosePerKg:0,doseUnit:"IE",maxDose:undefined,concentration:undefined,concUnit:"IE"});
});

test("mass-only cycle cannot clear values by passing through IE",()=>{ expect(nextMassUnit("g")).toBe("ug"); expect(nextMassUnit("IE")).toBe("IE"); });

test("legacy incompatible concentration can be corrected without changing the dose", () => {
  const med = {...newMed(),doseUnit:"mg" as const,dosePerKg:0.25,concUnit:"IE" as const,concentration:1000};
  const repaired = changeConcentrationUnit(med, nextConcentrationUnit(med));
  expect(repaired).toMatchObject({doseUnit:"mg",dosePerKg:0.25,concUnit:"mg",concentration:undefined});
  const ie = {...med,doseUnit:"IE" as const,concUnit:"mg" as const};
  expect(changeConcentrationUnit(ie,nextConcentrationUnit(ie))).toMatchObject({doseUnit:"IE",concUnit:"IE",concentration:undefined});
});
