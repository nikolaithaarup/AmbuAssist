import { pneumoniaScores, type PneumoniaContext } from "../../domain/bloodgas/consultation";
import { makeEmptyBloodGasFormValues, parseBloodGasFormValues, validateBloodGasField } from "./helpers";
import { reviewMeasurements } from "./measurementReview";
import { VGAS_FIELDS } from "./fieldConfig";
import { formatVgasTestNote } from "./ppjQr";
import { extractTileCandidates } from "./scanCandidates";

test("incomplete decimal edits cannot create exact or bounded results, scores or QR entries", () => {
  for (const raw of ["7,", "7.", ">7,", "<7.", "7 1", "7e0"]) {
    const form = { ...makeEmptyBloodGasFormValues(), urea: raw };
    expect(validateBloodGasField("urea", raw)).toBe("invalid");
    expect(parseBloodGasFormValues(form).urea).toBeUndefined();
    expect(formatVgasTestNote(form)).toBeNull();
  }
});

test("all 17 fields retain their units and bounds without conversion into point values", () => {
  const form = {
    ph: "7,40", pco2: "5", po2: "6", hco3: "22", be: "-4", so2: "70", na: "142",
    k: "3.9", ca: "1.25", cl: "102", glucose: "7", lactate: "1", urea: "7.1",
    creatinine: "60", hct: "40", hgb: "9", crp: "15",
  };
  const expected = {
    ph: "", pco2: "kPa", po2: "kPa", hco3: "mmol/L", be: "mmol/L", so2: "%",
    na: "mmol/L", k: "mmol/L", ca: "mmol/L", cl: "mmol/L", glucose: "mmol/L",
    lactate: "mmol/L", urea: "mmol/L", creatinine: "µmol/L", hct: "%", hgb: "mmol/L", crp: "mg/L",
  };
  for (const k of Object.keys(form) as (keyof typeof form)[]) {
    expect(VGAS_FIELDS[k].unit).toBe(expected[k]);
    expect(parseBloodGasFormValues(form)[k]).toBe(Number(form[k].replace(",", ".")));
    for (const op of ["<", ">"]) {
      const limited = { ...makeEmptyBloodGasFormValues(), [k]: op + form[k] };
      expect(parseBloodGasFormValues(limited)[k]).toBeUndefined();
      expect(reviewMeasurements(limited)).toEqual([{ key: k, status: "bounded", flag: "check" }]);
    }
  }
  expect(reviewMeasurements(form).filter(row => row.flag === "compare").map(row => row.key))
    .toEqual(["na", "k", "ca", "cl"]);
});

test("OCR cannot relabel a pressure in mmHg or a mass concentration as the configured unit", () => {
  const word = (text: string, y: number) => ({ text, confidence: 99, bbox: { x0: 10, x1: 45, y0: y, y1: y + 12 } });
  for (const [field, unit] of [["pCO₂", "mmHg"], ["Hgb", "g/dL"], ["CRP", "mg/dL"]]) {
    expect(extractTileCandidates([word(field, 10), word("10", 35), word(unit, 55)])).toEqual([]);
  }
});

test("NICE NG250 boxes 1 and 2, one point per positive criterion, no double pressure point", () => {
  const c: PneumoniaContext = {
    adultCap: true, confusion: false, age: 64, respiratoryRate: 29, systolic: 90, diastolic: 61, urea: 7,
  };
  for (const patch of [{ confusion: true }, { age: 65 }, { respiratoryRate: 30 }, { systolic: 89 },
    { diastolic: 60 }, { systolic: 89, diastolic: 60 }]) {
    expect(pneumoniaScores({ ...c, ...patch })).toMatchObject({ crb: 1, curb: 1 });
  }
  expect(pneumoniaScores({ ...c, urea: 7.01 })).toMatchObject({ crb: 0, curb: 1 });
  expect(pneumoniaScores({ ...c, diastolic: 90 })).toMatchObject({ crb: null, curb: null });
  expect(pneumoniaScores({ ...c, confusion: undefined as unknown as null })).toMatchObject({ crb: null, curb: null });
  const limited = parseBloodGasFormValues({ ...makeEmptyBloodGasFormValues(), urea: ">7" });
  expect(pneumoniaScores({ ...c, urea: limited.urea })).toMatchObject({ crb: 0, curb: null });
});
