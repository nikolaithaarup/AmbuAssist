export type SpinalTraumaStepId = "eligibility" | "penetrating" | "critical" | "tenderOrNeuro";
export type SpinalTraumaOutcomeId = "none" | "spinal" | "timeCritical" | "unavailable";
export type SpinalTraumaAnswer = "yes" | "no" | "unavailable";

export function getSpinalTraumaTransition(
  step: SpinalTraumaStepId,
  answer: SpinalTraumaAnswer,
): SpinalTraumaStepId | SpinalTraumaOutcomeId {
  if (answer !== "yes" && answer !== "no") return "unavailable";
  switch (step) {
    case "eligibility": return answer === "yes" ? "penetrating" : "unavailable";
    case "penetrating": return answer === "yes" ? "none" : "critical";
    case "critical": return answer === "yes" ? "timeCritical" : "tenderOrNeuro";
    case "tenderOrNeuro": return answer === "yes" ? "spinal" : "none";
    default: return "unavailable";
  }
}

export function isSpinalTraumaStep(
  value: SpinalTraumaStepId | SpinalTraumaOutcomeId,
): value is SpinalTraumaStepId {
  return value === "eligibility" || value === "penetrating" || value === "critical" || value === "tenderOrNeuro";
}

export function spinalOutcome(answers: Partial<Record<SpinalTraumaStepId, SpinalTraumaAnswer>>): SpinalTraumaOutcomeId {
  let current: SpinalTraumaStepId | SpinalTraumaOutcomeId = "eligibility";
  while (isSpinalTraumaStep(current)) {
    current = getSpinalTraumaTransition(current, answers[current] ?? "unavailable");
  }
  return current;
}
