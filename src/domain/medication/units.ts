export type DoseUnit = "ug" | "mg" | "g" | "IE";

export function isDoseUnit(unit: unknown): unit is DoseUnit {
  return unit === "ug" || unit === "mg" || unit === "g" || unit === "IE";
}

export function isPositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

// IE/IU is activity, not mass. Never infer a product-specific conversion.
function massPower(unit: DoseUnit): number {
  switch (unit) {
    case "ug": return -3;
    case "mg": return 0;
    case "g": return 3;
    default: return NaN;
  }
}

export function unitToMgFactor(unit: DoseUnit): number {
  return 10 ** massPower(unit);
}

export function toMg(value: number, unit: DoseUnit): number {
  return convertDose(value, unit, "mg");
}

// Shift decimal exponents directly. Multiplying through an intermediate
// floating point mg value can change an editable amount on a round trip.
function shift(value: number, places: number): number {
  const [digits, power = "0"] = String(value).split("e");
  return Number(`${digits}e${Number(power) + places}`);
}

export function convertDose(value: number, from: DoseUnit, to: DoseUnit): number {
  const places = massPower(from) - massPower(to);
  if (!Number.isFinite(value) || !Number.isFinite(places)) return NaN;
  const converted = shift(value, places);
  return Number.isFinite(converted) && shift(converted, -places) === value ? converted : NaN;
}
