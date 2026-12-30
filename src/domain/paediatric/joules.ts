export type JouleCalculationResult = {
  rawJoules: number;
  joules: number;
  joulesCapped: boolean;
};

export function calculateJoules(
  weightKg: number,
  joulesPerKg: number,
): JouleCalculationResult {
  const product = weightKg * joulesPerKg;
  const rawJoules =
    Number.isFinite(weightKg) && weightKg > 0 &&
    Number.isFinite(joulesPerKg) && joulesPerKg > 0 &&
    Number.isFinite(product) && product > 0 ? product : NaN;
  const joules = Number.isFinite(rawJoules) ? Math.min(rawJoules, 120) : NaN;
  const joulesCapped = Number.isFinite(rawJoules) ? rawJoules > 120 : false;

  return { rawJoules, joules, joulesCapped };
}
