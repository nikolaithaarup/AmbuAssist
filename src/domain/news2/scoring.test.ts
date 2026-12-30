import {
  calculateNews2,
  readObservation,
  calculateNews2Total,
  classifyNews2Escalation,
  hasAnyThree,
  scoreConsciousness,
  scoreHR,
  scoreRR,
  scoreSBP,
  scoreSpO2,
  scoreTemp,
} from "./scoring";

describe("NEWS2 scoring", () => {
  // RCP NEWS2 observation chart, Dec 2022. Independent integer cells and
  // columns, not generated from scorer thresholds. See docs/NEWS2.md.
  test.each([
    [8, 3],
    [9, 1],
    [11, 1],
    [12, 0],
    [20, 0],
    [21, 2],
    [24, 2],
    [25, 3],
  ])("RR %i → %i", (n, p) => expect(scoreRR(n)).toBe(p));
  test.each([
    [90, 3],
    [91, 2],
    [100, 2],
    [101, 1],
    [110, 1],
    [111, 0],
    [219, 0],
    [220, 3],
  ])("SBP %i → %i", (n, p) => expect(scoreSBP(n)).toBe(p));
  test.each([
    [40, 3],
    [41, 1],
    [50, 1],
    [51, 0],
    [90, 0],
    [91, 1],
    [110, 1],
    [111, 2],
    [130, 2],
    [131, 3],
  ])("pulse %i → %i", (n, p) => expect(scoreHR(n)).toBe(p));
  describe("temperature boundaries", () => {
    test.each([
      [34.9, 3],
      [35, 3],
      [35.1, 1],
      [35.9, 1],
      [36, 1],
      [36.1, 0],
      [37.9, 0],
      [38, 0],
      [38.1, 1],
      [38.9, 1],
      [39, 1],
      [39.1, 2],
    ])("scores temperature %s as %s", (value, expected) => {
      expect(scoreTemp(value)).toBe(expected);
    });
  });

  test.each([
    // SpO2, Scale 1, Scale 2 air, Scale 2 on supplemental oxygen
    [1, 3, 3, 3],
    [83, 3, 3, 3],
    [84, 3, 2, 2],
    [85, 3, 2, 2],
    [86, 3, 1, 1],
    [87, 3, 1, 1],
    [88, 3, 0, 0],
    [91, 3, 0, 0],
    [92, 2, 0, 0],
    [93, 2, 0, 1],
    [94, 1, 0, 1],
    [95, 1, 0, 2],
    [96, 0, 0, 2],
    [97, 0, 0, 3],
    [100, 0, 0, 3],
  ])("RCP SpO₂ %i, both scales and oxygen states", (n, one, air, oxygen) => {
    expect(scoreSpO2(1, n, false)).toEqual({ spo2Points: one, o2Points: 0 });
    expect(scoreSpO2(1, n, true)).toEqual({ spo2Points: one, o2Points: 2 });
    expect(scoreSpO2(2, n, false)).toEqual({ spo2Points: air, o2Points: 0 });
    expect(scoreSpO2(2, n, true)).toEqual({ spo2Points: oxygen, o2Points: 2 });
  });
  test.each([NaN, Infinity, -Infinity, -1, 0, 999, 51.01])(
    "rejects %s",
    (n) => {
      for (const score of [scoreRR, scoreHR, scoreSBP, scoreTemp])
        expect(score(n)).toBeNull();
      expect(scoreSpO2(2, n, true)).toEqual({ spo2Points: null, o2Points: 2 });
    },
  );
  test("preserves confirmed red flags but withholds any incomplete total", () => {
    const missing = {
      hr: 72,
      rr: 12,
      spo2: 97,
      sbp: 123,
      temp: 37,
      scale: 2 as const,
      avpu: null,
      onO2: null,
    };
    expect(calculateNews2(missing)).toMatchObject({
      total: null,
      spo2Points: null,
      pC: null,
    });
    expect(calculateNews2({ ...missing, spo2: 81 })).toMatchObject({
      total: null,
      anyThree: true,
    });
    expect(calculateNews2({ ...missing, avpu: "C", sbp: NaN })).toMatchObject({
      total: null,
      anyThree: true,
    });
    expect(calculateNews2Total([])).toBeNull();
    expect(classifyNews2Escalation(null, false)).toBeNull();
    expect(readObservation("temp", "37,2")).toEqual({
      status: "assessed",
      value: 37.2,
    });
    for (const raw of ["101", "1e2", "0xff", "94,1", "99%", "-1", "12."])
      expect(readObservation("spo2", raw).status).toBe("invalid");
    expect(readObservation("rr", null).status).toBe("unobtainable");
    expect(readObservation("hr", " ").status).toBe("missing");
  });
  test.each([
    ["A", 0],
    ["C", 3],
    ["V", 3],
    ["P", 3],
    ["U", 3],
  ] as const)("scores consciousness %s as %s", (avpu, expected) => {
    expect(scoreConsciousness(avpu)).toBe(expected);
  });

  test("calculates total and anyThree from the same component points", () => {
    const parts = [1, 2, 2, 0, 1, 3, 0];
    expect(calculateNews2Total(parts)).toBe(9);
    expect(hasAnyThree(parts)).toBe(true);
    expect(hasAnyThree([1, 2, 2, 0, 1, 0, 0])).toBe(false);
  });

  test("aggregates the individual scores without UI state", () => {
    expect(
      calculateNews2({
        rr: 25,
        spo2: 93,
        sbp: 100,
        hr: 111,
        temp: 39.1,
        onO2: true,
        scale: 1,
        avpu: "V",
      }),
    ).toEqual({
      total: 16,
      anyThree: true,
      pRR: 3,
      spo2Points: 2,
      o2Points: 2,
      pSBP: 2,
      pHR: 2,
      pC: 3,
      pT: 2,
    });
  });

  describe("escalation classification", () => {
    test.each([
      [0, false, "news2_guidance_0"],
      [1, false, "news2_guidance_low"],
      [4, false, "news2_guidance_low"],
      [5, false, "news2_guidance_med"],
      [6, false, "news2_guidance_med"],
      [3, true, "news2_guidance_any3"],
      [5, true, "news2_guidance_med"],
      [7, false, "news2_guidance_high"],
      [7, true, "news2_guidance_high"],
    ] as const)(
      "classifies total %s with anyThree=%s as %s",
      (total, anyThree, expected) => {
        expect(classifyNews2Escalation(total, anyThree)).toBe(expected);
      },
    );
  });
});
