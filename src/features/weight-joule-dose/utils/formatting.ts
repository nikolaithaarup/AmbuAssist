import { decimalText } from "./parsing";
import type { DoseUnit } from "../../../state/settings";

export function fmtInt(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return String(Math.round(value));
}

export function fmtNum(value: number | string): string {
  return (typeof value === "number" ? decimalText(value) : value).replace(".", ",");
}

export function trimTrailingZeros(value: string): string {
  return value.replace(/\.?0+$/, "");
}

// Do not round a fractional dose, measured weight or concentration to the
// nearest whole unit. Drop numerical noise only beyond the input precision.
export function fmtSmartDose(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return fmtNum(Number(value.toPrecision(14)));
}

export const fmtSmartMl = fmtSmartDose;

export function unitLabel(unit: DoseUnit, language: "en" | "da"): string {
  if (unit === "IE") return language === "en" ? "IU" : "IE";
  return unit === "ug" ? (language === "da" ? "mikrogram" : "micrograms") : unit;
}
