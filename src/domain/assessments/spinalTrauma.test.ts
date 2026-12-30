import {
  answerAssessmentStep,
  createAssessmentFlowState,
  goBackInAssessment,
  type AssessmentDefinition,
} from "../assessment-flow/flow";
import {
  getSpinalTraumaTransition,
  isSpinalTraumaStep,
  spinalOutcome,
  type SpinalTraumaAnswer,
  type SpinalTraumaStepId,
} from "./spinalTrauma";

const flowDefinition: AssessmentDefinition<SpinalTraumaStepId, SpinalTraumaAnswer> = {
  startStepId: "penetrating",
  steps: (["penetrating", "critical", "tenderOrNeuro"] as const).map((id) => ({
    id,
    next: (answer) => {
      const next = getSpinalTraumaTransition(id, answer);
      return isSpinalTraumaStep(next) ? next : null;
    },
  })),
};

describe("spinal trauma decision regression", () => {
  test("penetrating trauma retains immediate none outcome", () => {
    expect(getSpinalTraumaTransition("penetrating", "yes")).toBe("none");
  });
  test("time-critical and spinal paths retain their outcomes", () => {
    expect(getSpinalTraumaTransition("critical", "yes")).toBe("timeCritical");
    expect(getSpinalTraumaTransition("critical", "no")).toBe("tenderOrNeuro");
    expect(getSpinalTraumaTransition("tenderOrNeuro", "yes")).toBe("spinal");
    expect(getSpinalTraumaTransition("tenderOrNeuro", "no")).toBe("none");
  });

  test("back navigation allows an earlier answer to recalculate the branch", () => {
    let state = createAssessmentFlowState(flowDefinition);
    state = answerAssessmentStep(flowDefinition, state, "penetrating", "no");
    state = answerAssessmentStep(flowDefinition, state, "critical", "no");
    expect(state.path).toEqual(["penetrating", "critical", "tenderOrNeuro"]);

    state = goBackInAssessment(state);
    state = answerAssessmentStep(flowDefinition, state, "critical", "yes");

    expect(state.completed).toBe(true);
    expect(state.path).toEqual(["penetrating", "critical"]);
    expect(state.answers).toEqual({ penetrating: "no", critical: "yes" });
    expect(getSpinalTraumaTransition("critical", "yes")).toBe("timeCritical");
  });
});

describe("SST adult flowchart §8 requires eligibility and definite answers", () => {
  test("does not give a negative recommendation for missing scope or uncertain findings", () => {
    expect(spinalOutcome({ penetrating: "yes" })).toBe("unavailable");
    expect(spinalOutcome({ eligibility: "no" })).toBe("unavailable");
    expect(spinalOutcome({ eligibility: "yes", penetrating: "no", critical: "no" })).toBe("unavailable");
    for (const step of ["eligibility", "penetrating", "critical", "tenderOrNeuro"] as const) {
      expect(getSpinalTraumaTransition(step, "unavailable")).toBe("unavailable");
    }
  });
  test("after eligibility, follows the assessed branch only", () => {
    expect(spinalOutcome({ eligibility: "yes", penetrating: "yes" })).toBe("none");
    const blunt = { eligibility: "yes", penetrating: "no" } as const;
    expect(spinalOutcome({ ...blunt, critical: "yes" })).toBe("timeCritical");
    expect(spinalOutcome({ ...blunt, critical: "no", tenderOrNeuro: "yes" })).toBe("spinal");
    expect(spinalOutcome({ ...blunt, critical: "no", tenderOrNeuro: "no" })).toBe("none");
  });
});
