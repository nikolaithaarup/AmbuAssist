import { calculatePressResult } from "./press";
import { classifyBvc, classifyNihss, sumAssessmentAnswers } from "./simpleScores";
import { calculateWellsDvtScore, classifyWellsDvtTwoTier } from "../wells-dvt/scoring";

// Source order and point values are independent of production constants.
// Source editions, clinical limits and regional alternatives in docs/SCORE_ACCEPTANCE.md.
function digits(index: number, length: number, radix: number) {
  return index.toString(radix).padStart(length, "0").split("").map(Number);
}

test("all 1,024 binary selections in NICE NG158 table 1", () => {
  const criteria = [
    "cancer", "paralysis", "bedridden", "tenderness", "swollen_leg",
    "calf_3cm", "pitting", "collateral", "previous", "alt_dx",
  ];
  for (let i = 0; i < 1024; i++) {
    const bits = digits(i, 10, 2);
    const answers = Object.fromEntries(criteria.map((id, j) => [id, Boolean(bits[j])]));
    const expected = bits.slice(0, 9).filter(Boolean).length - 2 * bits[9];
    const score = calculateWellsDvtScore(answers);
    expect(score).toBe(expected);
    expect(score !== null && classifyWellsDvtTwoTier(score)).toBe(expected >= 2);
  }
});

test("ILCOR table 1, one negative stop and 60 complete positive PreSS paths", () => {
  for (let i = 0; i < 16; i++) {
    const [arm, speech, face, other] = digits(i, 4, 2);
    const first = { p1_arm: arm, p1_speech: speech, p1_face: face, p1_other: other };
    expect(calculatePressResult(first)).toMatchObject({
      part1Score: arm + speech + face + other,
      part2Required: i !== 0, complete: i === 0, part2Score: null,
    });
    if (i === 0) continue;
    for (let j = 0; j < 4; j++) {
      const [loc, gaze] = digits(j, 2, 2);
      const result = calculatePressResult({ ...first, p2_loc: loc, p2_gaze: gaze });
      expect(result.part2Score).toBe(arm + loc + gaze);
      expect(result.part2Positive).toBe(arm + loc + gaze >= 2);
      expect(result.complete).toBe(true);
    }
  }
});

test("all 243 five-item sums for Apgar and FLACC and all 64 Danish BVC paths", () => {
  const five = ["a", "b", "c", "d", "e"];
  for (let i = 0; i < 243; i++) {
    const values = digits(i, 5, 3);
    const answers = Object.fromEntries(five.map((id, j) => [id, values[j]]));
    const [a, b, c, d, e] = values;
    expect(sumAssessmentAnswers(five, answers)).toBe(a + b + c + d + e);
  }
  const six = [...five, "f"];
  for (let i = 0; i < 64; i++) {
    const values = digits(i, 6, 2);
    const answers = Object.fromEntries(six.map((id, j) => [id, values[j]]));
    const expected = values.filter(Boolean).length;
    expect(sumAssessmentAnswers(six, answers, 1)).toBe(expected);
    expect(classifyBvc(expected)).toBe(["low", "moderate", "moderate", "high", "high", "high", "high"][expected]);
  }
});

test("the legacy NIHSS band helper rejects values outside the mathematical domain", () => {
  for (const invalid of [-1, 0.1, 43, Infinity, NaN]) expect(classifyNihss(invalid)).toBeNull();
});
