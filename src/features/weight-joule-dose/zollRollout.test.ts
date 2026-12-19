import { canShowZollNotice, zollRolloutPhase, ZOLL_NOTICE_START, ZOLL_ROLLOUT_START, ZOLL_ROLLOUT_END } from "./zollRollout";

describe("ZOLL week 2 rollout", () => {
  test("switches at midnight in Denmark, not midnight UTC", () => {
    expect(ZOLL_ROLLOUT_START).toBe(Date.parse("2027-01-10T23:00:00Z"));
    expect(ZOLL_ROLLOUT_END).toBe(Date.parse("2027-01-17T23:00:00Z"));
    expect(zollRolloutPhase(ZOLL_NOTICE_START - 1)).toBe("hidden");
    expect(zollRolloutPhase(ZOLL_NOTICE_START)).toBe("upcoming");
    expect(zollRolloutPhase(ZOLL_ROLLOUT_START - 1)).toBe("upcoming");
    expect(zollRolloutPhase(ZOLL_ROLLOUT_START)).toBe("rollout");
    expect(zollRolloutPhase(ZOLL_ROLLOUT_END - 1)).toBe("rollout");
    expect(zollRolloutPhase(ZOLL_ROLLOUT_END)).toBe("after");
    expect(zollRolloutPhase(NaN)).toBe("hidden");
  });
  test("allows only two advance notices per persisted counter", () => {
    const now = ZOLL_ROLLOUT_START - 1;
    expect(canShowZollNotice(now, null)).toBe(true);
    expect(canShowZollNotice(now, "1")).toBe(true);
    for (const count of ["2", "3", "-1", "NaN", "1.5"]) {
      expect(canShowZollNotice(now, count)).toBe(false);
    }
    expect(canShowZollNotice(ZOLL_ROLLOUT_START, null)).toBe(false);
    expect(canShowZollNotice(ZOLL_ROLLOUT_END, null)).toBe(false);
    expect(canShowZollNotice(ZOLL_NOTICE_START - 1, null)).toBe(false);
  });
});
