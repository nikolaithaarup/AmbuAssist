import { VGAS_FIELDS } from "./fieldConfig";
import { validateBloodGasField } from "./helpers";
import type { BloodGasFieldKey, BloodGasFormValues } from "./types";

// ASCII and a single line avoid keyboard-wedge newline and Unicode issues in PPJ.
const labels: Record<BloodGasFieldKey, string> = {
  ph: "pH", pco2: "pCO2", po2: "pO2", hco3: "HCO3", be: "BE", so2: "sO2",
  na: "Na", k: "K", ca: "Ca", cl: "Cl", glucose: "Glukose", lactate: "Laktat",
  urea: "Urea", creatinine: "Kreatinin", hct: "Hct", hgb: "Hgb", crp: "CRP",
};
export function formatVgasTestNote(form: BloodGasFormValues): string | null {
  const parts: string[] = [];
  for (const key of Object.keys(labels) as BloodGasFieldKey[]) {
    const raw = form[key].trim();
    const status = validateBloodGasField(key, raw);
    if (status === "empty") continue;
    if (status !== "valid" && status !== "bounded") return null;
    // Preserve the exact precision, sign and inequality; only normalize spacing/decimal separator.
    const value = raw.replace(/\s+/g, "").replace(".", ",");
    const unit = VGAS_FIELDS[key].unit.replace("µ", "u");
    parts.push(labels[key] + " " + value + (unit ? " " + unit : ""));
  }
  return parts.length ? "TEST - IKKE TIL JOURNAL | VGAS/CRP: " + parts.join("; ") : null;
}

type Qr = {
  addData: (data: string, mode: "Byte") => void;
  make: () => void;
  createDataURL: (cellSize: number, margin: number) => string;
  getModuleCount: () => number;
  isDark: (row: number, col: number) => boolean;
};
// Reuse the bundled MIT-licensed watch encoder; no remote QR service.
export function makeVgasQr(note: string): Qr {
  const generator = require("../../../public/watch-qrcode.js") as (version: number, level: string) => Qr;
  const qr = generator(0, "M");
  qr.addData(note, "Byte");
  qr.make();
  return qr;
}
