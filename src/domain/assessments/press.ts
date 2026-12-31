export const PRESS_PART_1_IDS = ["p1_face", "p1_arm", "p1_speech", "p1_other"] as const;
// ILCOR 2024 evidence update, PreSS table 1. Arm drift is observed once.
export const PRESS_PART_2_IDS = ["p1_arm", "p2_loc", "p2_gaze"] as const;
export type PressItemId = (typeof PRESS_PART_1_IDS)[number] | (typeof PRESS_PART_2_IDS)[number];
export type PressAnswers = Partial<Record<PressItemId, number | null>>;

export function calculatePressResult(answers: PressAnswers) {
  const valid = (id: PressItemId) => answers[id] === 0 || answers[id] === 1;
  const sum = (ids: readonly PressItemId[]) =>
    ids.every(valid) ? ids.filter((id) => answers[id] === 1).length : null;
  const part1Score = sum(PRESS_PART_1_IDS);
  const part1Positive = PRESS_PART_1_IDS.some((id) => answers[id] === 1);
  const part2Required = part1Score !== null && part1Score > 0;
  const part2Score = part2Required ? sum(PRESS_PART_2_IDS) : null;
  const unexpectedPart2 = !part2Required && (answers.p2_loc !== undefined || answers.p2_gaze !== undefined);
  return {
    part1Score,
    part2Score,
    answeredCount: [...PRESS_PART_1_IDS, "p2_loc" as const, "p2_gaze" as const].filter(valid).length,
    complete: !unexpectedPart2 && part1Score !== null && (!part2Required || part2Score !== null),
    part1Positive: part1Positive ? true : part1Score === null ? null : false,
    part2Required,
    part2Positive: part2Score === null ? null : part2Score >= 2,
    anyFinding: part1Positive || answers.p2_loc === 1 || answers.p2_gaze === 1,
  };
}
