import type { DoseUnit } from "../../../state/settings";

export function fmtInt(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return String(Math.round(value));
}

export function fmtNum(value: number | string): string {
  return String(value).replace(".", ",");
}

export function trimTrailingZeros(value: string): string {
  return value.replace(/\.?0+$/, "");
}

// These are calculated values, not prescribed rounding instructions. Preserve
// meaningful decimal digits and suppress binary floating-point representation noise.
const calculatedValueFormatter = new Intl.NumberFormat("da-DK", {
  useGrouping: false, maximumSignificantDigits: 12,
});
export function fmtSmartDose(value: number): string {
  return Number.isFinite(value) ? calculatedValueFormatter.format(value) : "—";
}
export function fmtSmartMl(value: number): string {
  return fmtSmartDose(value);
}

export function unitLabel(unit: DoseUnit, language: "en" | "da"): string {
  if (unit === "IE") return language === "en" ? "IU" : "IE";
  return unit;
}
