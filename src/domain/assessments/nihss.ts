// NIHSS form, February 2024. Each side is recorded independently.
export const maxima = {
  "1a": 3,
  "1b": 2,
  "1c": 2,
  "2": 2,
  "3": 3,
  "4": 3,
  "5L": 4,
  "5R": 4,
  "6L": 4,
  "6R": 4,
  "7": 2,
  "8": 2,
  "9": 3,
  "10": 2,
  "11": 2,
};
export const untestable = new Set(["5L", "5R", "6L", "6R", "7", "10"]);
export type NihssAnswer = number | "UN" | "incomplete";
export function assessNihss(answers: Partial<Record<string, NihssAnswer>>) {
  const unknown: string[] = [];
  let total = 0;
  for (const [id, max] of Object.entries(maxima)) {
    const score = answers[id];
    if (
      typeof score !== "number" ||
      !Number.isInteger(score) ||
      score < 0 ||
      score > max
    )
      unknown.push(id);
    else total += score;
  }
  if (answers["1a"] === 3) {
    // Coma rules. Do not silently overwrite an examiner's conflicting input.
    for (const [id, score] of [
      ["8", 2],
      ["9", 3],
    ] as const) {
      if (answers[id] !== score && !unknown.includes(id)) unknown.push(id);
    }
  }
  return { total: unknown.length ? null : total, unknown };
}
