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
  // NINDS item 7 counts affected limbs. A limb scored as having no
  // movement cannot contribute. Never infer ataxia from weakness.
  const immobile = ["5L", "5R", "6L", "6R"].filter((id) => answers[id] === 4);
  const ataxia = answers["7"];
  if ((ataxia === 1 || ataxia === 2) && ataxia > 4 - immobile.length) {
    unknown.push(...immobile, "7");
  }
  // Item 9, score 3, requires no one-step commands followed. Ask for
  // review of both entries. Do not select or change a response.
  if (answers["9"] === 3 && (answers["1c"] === 0 || answers["1c"] === 1)) {
    unknown.push("1c", "9");
  }
  return { total: unknown.length ? null : total, unknown };
}
