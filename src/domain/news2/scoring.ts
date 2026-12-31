export type SpO2Scale = 1 | 2;
export type Avpu = "A" | "C" | "V" | "P" | "U";

// Technical input envelope only. Values outside it require direct assessment,
// never clamping, extrapolation or an assumed zero score.
export const entryLimits = {
  rr: [1, 100],
  sbp: [1, 350],
  hr: [1, 350],
  temp: [10, 50],
  spo2: [1, 100],
} as const;
type Vital = keyof typeof entryLimits;
export type Observation =
  | { status: "missing" | "unobtainable" | "invalid"; value: null }
  | { status: "assessed"; value: number };
function valid(field: Vital, n: number) {
  const [min, max] = entryLimits[field];
  return (
    Number.isFinite(n) && n >= min && n <= max &&
    Number.isInteger(field === "temp" ? n * 10 : n)
  );
}
export function readObservation(field: Vital, raw: string | null): Observation {
  if (raw === null) return { status: "unobtainable", value: null };
  const input = raw.trim();
  if (!input) return { status: "missing", value: null };
  const syntax = field === "temp" ? /^\d+(?:[.,]\d)?$/ : /^\d+$/;
  const n = Number(input.replace(",", "."));
  return syntax.test(input) && valid(field, n)
    ? { status: "assessed", value: n }
    : { status: "invalid", value: null };
}

export function scoreRR(rr: number): number | null {
  if (!valid("rr", rr)) return null;
  if (rr <= 8) return 3;
  if (rr <= 11) return 1;
  if (rr <= 20) return 0;
  if (rr <= 24) return 2;
  return 3;
}

export function scoreSBP(sbp: number): number | null {
  if (!valid("sbp", sbp)) return null;
  if (sbp <= 90) return 3;
  if (sbp <= 100) return 2;
  if (sbp <= 110) return 1;
  if (sbp <= 219) return 0;
  return 3;
}

export function scoreHR(hr: number): number | null {
  if (!valid("hr", hr)) return null;
  if (hr <= 40) return 3;
  if (hr <= 50) return 1;
  if (hr <= 90) return 0;
  if (hr <= 110) return 1;
  if (hr <= 130) return 2;
  return 3;
}

export function scoreTemp(temp: number): number | null {
  if (!valid("temp", temp)) return null;
  if (temp <= 35.0) return 3;
  if (temp <= 36.0) return 1;
  if (temp <= 38.0) return 0;
  if (temp <= 39.0) return 1;
  return 2;
}

export function scoreSpO2(
  scale: SpO2Scale,
  spo2: number,
  onO2: boolean | null,
) {
  const o2Points = typeof onO2 === "boolean" ? (onO2 ? 2 : 0) : null;

  if (!valid("spo2", spo2) || (scale !== 1 && scale !== 2))
    return { spo2Points: null, o2Points };

  if (scale === 1) {
    if (spo2 <= 91) return { spo2Points: 3, o2Points };
    if (spo2 <= 93) return { spo2Points: 2, o2Points };
    if (spo2 <= 95) return { spo2Points: 1, o2Points };
    return { spo2Points: 0, o2Points };
  }

  if (spo2 <= 83) return { spo2Points: 3, o2Points };
  if (spo2 <= 85) return { spo2Points: 2, o2Points };
  if (spo2 <= 87) return { spo2Points: 1, o2Points };
  if (spo2 <= 92 || onO2 === false) return { spo2Points: 0, o2Points };
  if (onO2 !== true) return { spo2Points: null, o2Points };
  if (spo2 <= 94) return { spo2Points: 1, o2Points };
  if (spo2 <= 96) return { spo2Points: 2, o2Points };
  return { spo2Points: 3, o2Points };
}

export function scoreConsciousness(avpu: Avpu | null): number | null {
  if (!avpu || !["A", "C", "V", "P", "U"].includes(avpu)) return null;
  return avpu === "A" ? 0 : 3;
}

export function calculateNews2Total(parts: (number | null)[]): number | null {
  // RR, saturation, oxygen, SBP, pulse, ACVPU, temperature.
  if (parts.length !== 7) return null;
  const [, , oxygen, , , consciousness] = parts;
  if (oxygen !== 0 && oxygen !== 2) return null;
  if (consciousness !== 0 && consciousness !== 3) return null;
  let total = 0;
  // A sparse entry is missing. Array.some and reduce would skip it.
  for (const p of parts) {
    if (p === null || !Number.isInteger(p) || p < 0 || p > 3) return null;
    total += p;
  }
  return total;
}

export function hasAnyThree(parts: (number | null)[]): boolean {
  return parts.some((points) => points === 3);
}

export type News2Input = {
  rr: number;
  spo2: number;
  sbp: number;
  hr: number;
  temp: number;
  onO2: boolean | null;
  scale: SpO2Scale;
  avpu: Avpu | null;
};

export function calculateNews2(input: News2Input) {
  const pRR = scoreRR(input.rr);
  const { spo2Points, o2Points } = scoreSpO2(
    input.scale,
    input.spo2,
    input.onO2,
  );
  const pSBP = scoreSBP(input.sbp);
  const pHR = scoreHR(input.hr);
  const pT = scoreTemp(input.temp);
  const pC = scoreConsciousness(input.avpu);
  const parts = [pRR, spo2Points, o2Points, pSBP, pHR, pC, pT];

  return {
    total: calculateNews2Total(parts),
    anyThree: hasAnyThree(parts),
    pRR,
    spo2Points,
    o2Points,
    pSBP,
    pHR,
    pC,
    pT,
  };
}

export function classifyNews2Escalation(
  total: number | null,
  anyThree: boolean,
) {
  // Without a red parameter ACVPU must be 0 and six other cells are at most 2.
  if (
    total === null || !Number.isInteger(total) || typeof anyThree !== "boolean" ||
    (anyThree ? total < 3 || total > 20 : total < 0 || total > 12)
  )
    return null;
  if (total === 0) return "news2_guidance_0";
  if (total >= 7) return "news2_guidance_high";
  if (total >= 5) return "news2_guidance_med";
  if (anyThree) return "news2_guidance_any3";
  return "news2_guidance_low";
}
