import { calculatePressResult, type PressAnswers } from "./press";

// Gude et al., as tabulated in ILCOR 2024 Appendix B5, Table 1.
const negative = { p1_face: 0, p1_arm: 0, p1_speech: 0, p1_other: 0 };
describe("PreSS two-part assessment", () => {
  test("negative part 1 does not manufacture a part 2 score", () => {
    expect(calculatePressResult(negative)).toMatchObject({
      part1Score: 0, part2Score: null, answeredCount: 4, complete: true, part1Positive: false, part2Required: false,
    });
    expect(calculatePressResult({ ...negative, p2_gaze: 1 })).toMatchObject({ complete: false, anyFinding: true });
  });

  test.each([
    [0, 0, 0, 0, false], [0, 1, 0, 1, false], [1, 1, 0, 2, true], [1, 1, 1, 3, true],
  ] as const)("reuses arm drift and assesses the severity threshold", (arm, loc, gaze, part2Score, part2Positive) => {
    const answers: PressAnswers = { ...negative, p1_other: 1, p1_arm: arm, p2_loc: loc, p2_gaze: gaze };
    expect(calculatePressResult(answers)).toMatchObject({
      part1Score: 1 + arm, part2Score, answeredCount: 6, complete: true, part1Positive: true, part2Positive,
    });
  });

  test("incomplete observations preserve a known positive finding", () => {
    expect(calculatePressResult({ p1_face: 1 })).toMatchObject({
      part1Score: null, part2Score: null, part1Positive: true, answeredCount: 1, complete: false,
    });
  });

  test.each([null, -1, 0.5, 2, NaN, Infinity])("unavailable or invalid item %p is never negative", (item) => {
    expect(calculatePressResult({ ...negative, p1_speech: item })).toMatchObject({
      complete: false, part1Score: null, part1Positive: null, part2Required: false,
    });
    expect(calculatePressResult({ ...negative, p1_face: 1, p2_loc: 0, p2_gaze: item })).toMatchObject({
      complete: false, part1Score: 1, part1Positive: true, part2Required: true, part2Score: null, part2Positive: null,
    });
  });
});
