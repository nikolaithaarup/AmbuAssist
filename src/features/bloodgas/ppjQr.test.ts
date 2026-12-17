// All values in this file are synthetic formatting/QR test vectors, not clinical records.
import { formatVgasTestNote, makeVgasQr } from "./ppjQr";
import { makeEmptyBloodGasFormValues } from "./helpers";
import jsQR from "../../vendor/jsQR";

test("exports only entered readings with units and an unmistakable ASCII test marker", () => {
  const note = formatVgasTestNote({ ...makeEmptyBloodGasFormValues(), ph: "7.280", be: "-9,7", glucose: "> 31.4", creatinine: "63", crp: "<5", lactate: "0" });
  expect(note).toBe("TEST - IKKE TIL JOURNAL | VGAS/CRP: pH 7,280; BE -9,7 mmol/L; Glukose >31,4 mmol/L; Laktat 0 mmol/L; Kreatinin 63 umol/L; CRP <5 mg/L");
  expect(note).toMatch(/^[ -~]+$/);
});
test("blocks empty, invalid and implausible samples rather than silently dropping readings", () => {
  const empty = makeEmptyBloodGasFormValues();
  expect(formatVgasTestNote(empty)).toBeNull();
  expect(formatVgasTestNote({ ...empty, ph: "7.4", k: "oops" })).toBeNull();
  expect(formatVgasTestNote({ ...empty, ph: "7.4", k: "99" })).toBeNull();
});
test("full 17-field QR round-trips through the existing phone QR decoder", () => {
  const note = formatVgasTestNote({ ph:"7.280", pco2:"5.12", po2:"6.84", hco3:"16.2", be:"-9.7", so2:"79.1", na:"137", k:"4.1", ca:"1.17", cl:"101", glucose:">31.4", lactate:"2.31", urea:"6.3", creatinine:"63", hct:"43", hgb:"9.4", crp:"<5" })!;
  expect(note.split("; ")).toHaveLength(17);
  const qr = makeVgasQr(note);
  const count = qr.getModuleCount(), scale = 5, size = (count + 8) * scale;
  const pixels = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) {
    if (!qr.isDark(y,x)) continue;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const i = (((y + 4) * scale + dy) * size + (x + 4) * scale + dx) * 4;
      pixels[i] = pixels[i+1] = pixels[i+2] = 0;
    }
  }
  expect(jsQR(pixels, size, size)?.data).toBe(note);
});
