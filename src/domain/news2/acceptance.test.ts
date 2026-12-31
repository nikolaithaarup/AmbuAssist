import {
  calculateNews2,
  calculateNews2Total,
  classifyNews2Escalation,
  scoreTemp,
  type News2Input,
} from "./scoring";

// Independently transcribed RCP chart 3 (December 2022), see docs/NEWS2.md.
// Vary one observation at a time about a zero-point baseline.
const baseline: News2Input = {
  rr: 16, spo2: 98, onO2: false, sbp: 120, hr: 72, avpu: "A", temp: 37, scale: 1,
};
const series = (...bands: [number, number][]) =>
  bands.flatMap(([count, points]) => Array<number>(count).fill(points));

test("each supported RR, SBP, pulse and temperature entry gives its RCP chart points", () => {
  const cases = [
    ["rr", 1, 1, series([8, 3], [3, 1], [9, 0], [4, 2], [76, 3])],
    ["sbp", 1, 1, series([90, 3], [10, 2], [10, 1], [109, 0], [131, 3])],
    ["hr", 1, 1, series([40, 3], [10, 1], [40, 0], [20, 1], [20, 2], [220, 3])],
    ["temp", 100, 10, series([251, 3], [10, 1], [20, 0], [10, 1], [110, 2])],
  ] as const;
  for (const [field, first, divisor, expected] of cases) {
    const actual = expected.map((_, i) =>
      calculateNews2({ ...baseline, [field]: (first + i) / divisor }).total,
    );
    expect(actual).toEqual(expected);
  }
});

test("SpO₂ 1–100, both scales on air and O₂, with independent oxygen points", () => {
  const scale1 = series([91, 3], [2, 2], [2, 1], [5, 0]);
  const scale2Low = series([83, 3], [2, 2], [2, 1]);
  const air = [...scale2Low, ...series([13, 0])];
  const oxygen = [...scale2Low, ...series([5, 0], [2, 1], [2, 2], [4, 3])];
  for (const [scale, onO2, saturation, extra] of [
    [1, false, scale1, 0], [1, true, scale1, 2],
    [2, false, air, 0], [2, true, oxygen, 2],
  ] as const) {
    const actual = Array.from({ length: 100 }, (_, i) =>
      calculateNews2({ ...baseline, scale, onO2, spo2: i + 1 }),
    );
    expect(actual.map((r) => r.spo2Points)).toEqual(saturation);
    expect(actual.map((r) => r.total)).toEqual(saturation.map((p) => p + extra));
    expect(actual.map((r) => r.anyThree)).toEqual(saturation.map((p) => p === 3));
  }
});

test("a full maximum is 20, with cold temperature scoring three points", () => {
  const extreme: News2Input = {
    rr: 8, spo2: 83, onO2: true, sbp: 90, hr: 131, avpu: "U", temp: 35, scale: 2,
  };
  expect(calculateNews2(extreme)).toMatchObject({ total: 20, anyThree: true });
  expect(classifyNews2Escalation(20, true)).toBe("news2_guidance_high");
  for (const key of Object.keys(extreme)) {
    const incomplete = { ...extreme, [key]: undefined };
    expect(calculateNews2(incomplete)).toMatchObject({ total: null, anyThree: true });
  }
});

test("missing and impossible point combinations cannot become a total or advice", () => {
  const cells = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < cells.length; i++) {
    const partial = cells.slice();
    delete partial[i];
    expect(calculateNews2Total(partial)).toBeNull();
  }
  for (const [i, points] of [[2, 1], [2, 3], [5, 1], [5, 2]]) {
    const malformed = cells.slice();
    malformed[i] = points;
    expect(calculateNews2Total(malformed)).toBeNull();
  }
  expect(scoreTemp("37" as unknown as number)).toBeNull();
  expect(classifyNews2Escalation(2, true)).toBeNull();
  expect(classifyNews2Escalation(13, false)).toBeNull();
  expect(classifyNews2Escalation(12, false)).toBe("news2_guidance_high");
});
