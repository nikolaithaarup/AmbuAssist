import { formatVgasTestNote, makeVgasQr } from "./ppjQr";
import { makeEmptyBloodGasFormValues } from "./helpers";
import jsQR from "../../vendor/jsQR";

test("exports only entered readings with units and an unmistakable ASCII test marker", () => {
  const note = formatVgasTestNote({ ...makeEmptyBloodGasFormValues(), ph: "7.130", be: "-19,9", glucose: "> 38.5", creatinine: "47", crp: "<5", lactate: "0" });
  expect(note).toBe("TEST - IKKE TIL JOURNAL | VGAS/CRP: pH 7,130; BE -19,9 mmol/L; Glukose >38,5 mmol/L; Laktat 0 mmol/L; Kreatinin 47 umol/L; CRP <5 mg/L");
  expect(note).toMatch(/^[ -~]+$/);
});
test("blocks empty, invalid and implausible samples rather than silently dropping readings", () => {
  const empty = makeEmptyBloodGasFormValues();
  expect(formatVgasTestNote(empty)).toBeNull();
  expect(formatVgasTestNote({ ...empty, ph: "7.4", k: "oops" })).toBeNull();
  expect(formatVgasTestNote({ ...empty, ph: "7.4", k: "99" })).toBeNull();
});
test("full 17-field QR round-trips through the existing phone QR decoder", () => {
  const note = formatVgasTestNote({ ph:"7.130", pco2:"2.98", po2:"8.39", hco3:"7.4", be:"-19.9", so2:"84.4", na:"125", k:"4.5", ca:"1.28", cl:"105", glucose:">38.5", lactate:"0.92", urea:"8.5", creatinine:"47", hct:"48", hgb:"10.2", crp:"<5" })!;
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
