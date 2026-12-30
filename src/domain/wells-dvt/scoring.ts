export const WELLS_DVT_CRITERION_POINTS = {
  cancer: 1,
  paralysis: 1,
  bedridden: 1,
  tenderness: 1,
  swollen_leg: 1,
  calf_3cm: 1,
  pitting: 1,
  collateral: 1,
  previous: 1,
  alt_dx: -2,
} as const;

export type WellsDvtCriterion = keyof typeof WELLS_DVT_CRITERION_POINTS;
export type WellsDvtSelections = Partial<Record<WellsDvtCriterion, boolean | null>>;
export type WellsDvtThreeTier = "low" | "moderate" | "high";

export function scoreWellsDvtCriterion(criterion: WellsDvtCriterion): number {
  return WELLS_DVT_CRITERION_POINTS[criterion];
}

export function calculateWellsDvtScore(
  selections: WellsDvtSelections,
): number | null {
  const criteria = Object.keys(WELLS_DVT_CRITERION_POINTS) as WellsDvtCriterion[];
  if (!criteria.every((id) => typeof selections[id] === "boolean")) return null;
  return criteria.reduce((sum, id) => sum + (selections[id] ? scoreWellsDvtCriterion(id) : 0), 0);
}

function validTotal(score: number): boolean {
  return Number.isInteger(score) && score >= -2 && score <= 9;
}

export function classifyWellsDvtTwoTier(score: number): boolean | null {
  return validTotal(score) ? score >= 2 : null;
}

export function classifyWellsDvtThreeTier(
  score: number,
): WellsDvtThreeTier | null {
  if (!validTotal(score)) return null;
  if (score <= 0) return "low";
  if (score <= 2) return "moderate";
  return "high";
}

export function classifyWellsDvt(score: number) {
  if (!validTotal(score)) return null;
  return {
    likely: classifyWellsDvtTwoTier(score),
    three: classifyWellsDvtThreeTier(score),
  };
}
