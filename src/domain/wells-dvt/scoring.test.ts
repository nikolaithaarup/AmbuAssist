import {
  calculateWellsDvtScore,
  classifyWellsDvt,
  classifyWellsDvtThreeTier,
  classifyWellsDvtTwoTier,
  scoreWellsDvtCriterion,
  type WellsDvtCriterion,
} from "./scoring";

describe("Wells DVT scoring", () => {
  // NICE NG158 table 1, independent of the production criterion map.
  const assessed = {
    cancer: false, paralysis: false, bedridden: false, tenderness: false, swollen_leg: false,
    calf_3cm: false, pitting: false, collateral: false, previous: false, alt_dx: false,
  };
  test("scores each assessed criterion, including the negative alternative diagnosis", () => {
    expect(calculateWellsDvtScore(assessed)).toBe(0);
    for (const id of Object.keys(assessed) as WellsDvtCriterion[]) {
      const expected = id === "alt_dx" ? -2 : 1;
      expect(scoreWellsDvtCriterion(id)).toBe(expected);
      expect(calculateWellsDvtScore({ ...assessed, [id]: true })).toBe(expected);
      expect(calculateWellsDvtScore({ ...assessed, [id]: null })).toBeNull();
      expect(calculateWellsDvtScore({ ...assessed, [id]: undefined })).toBeNull();
    }
  });
  test("cannot classify invalid or incomplete data", () => {
    expect(calculateWellsDvtScore({})).toBeNull();
    expect(calculateWellsDvtScore({ cancer: true })).toBeNull();
    for (const total of [-3, 10, 0.5, NaN, Infinity]) {
      expect(classifyWellsDvt(total)).toBeNull();
      expect(classifyWellsDvtTwoTier(total)).toBeNull();
      expect(classifyWellsDvtThreeTier(total)).toBeNull();
    }
  });
  test("subtracts two for an alternative diagnosis", () => {
    expect(calculateWellsDvtScore({ ...assessed, cancer: true, tenderness: true, alt_dx: true })).toBe(0);
  });

  test.each([
    [-2, false],
    [0, false],
    [1, false],
    [2, true],
    [3, true],
  ])("classifies two-tier score %i as likely=%s", (score, expected) => {
    expect(classifyWellsDvtTwoTier(score)).toBe(expected);
  });

  test.each([
    [-2, "low"],
    [0, "low"],
    [1, "moderate"],
    [2, "moderate"],
    [3, "high"],
  ] as const)("classifies three-tier score %i as %s", (score, expected) => {
    expect(classifyWellsDvtThreeTier(score)).toBe(expected);
  });

  test("preserves the score 2 boundary difference between classifications", () => {
    expect(classifyWellsDvt(2)).toEqual({
      likely: true,
      three: "moderate",
    });
  });
});
