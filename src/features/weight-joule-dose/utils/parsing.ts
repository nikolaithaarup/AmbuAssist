// Display plain decimal digits even for small converted doses. The settings
// editor must be able to read back exactly what it displayed.
export function decimalText(value: number): string {
  if (!Number.isFinite(value)) return "";
  const [digits, power] = String(Math.abs(value)).split("e");
  const sign = value < 0 ? "-" : "";
  if (!power) return sign + digits;
  const plain = digits.replace(".", "");
  const point = 1 + Number(power);
  if (point <= 0) return sign + "0." + "0".repeat(-point) + plain;
  if (point >= plain.length) return sign + plain + "0".repeat(point - plain.length);
  return sign + plain.slice(0, point) + "." + plain.slice(point);
}

export function toNum(value: string): number {
  const raw = String(value ?? "").trim().replace(",", ".");
  // No grouping, incomplete decimals, JS exponent / hex syntax or joining
  // separate digit groups. Reject unsupported precision instead of rounding.
  if (!/^\d{1,12}(?:\.\d{1,12})?$/.test(raw)) return NaN;
  const normalized = raw.replace(/^0+(?=\d)/, "").replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  const parsed = Number(normalized);
  if (normalized.replace(".", "").replace(/^0+|0+$/g, "").length > 12) return NaN;
  return Number.isFinite(parsed) && decimalText(parsed) === normalized ? parsed : NaN;
}
