// ISO week 2 of 2027, in Europe/Copenhagen (CET, UTC+01:00).
export const ZOLL_ROLLOUT_START = Date.parse("2027-01-11T00:00:00+01:00");
export const ZOLL_ROLLOUT_END = Date.parse("2027-01-18T00:00:00+01:00");
export const ZOLL_NOTICE_START = Date.parse("2026-12-08T00:00:00+01:00");
export const ZOLL_NOTICE_LIMIT = 2;

export type ZollRolloutPhase = "hidden" | "upcoming" | "rollout" | "after";

export function zollRolloutPhase(now: number): ZollRolloutPhase {
  if (!Number.isFinite(now) || now < ZOLL_NOTICE_START) return "hidden";
  if (now < ZOLL_ROLLOUT_START) return "upcoming";
  if (now < ZOLL_ROLLOUT_END) return "rollout";
  return "after";
}

export function canShowZollNotice(now: number, storedCount: string | null): boolean {
  const count = storedCount === null ? 0 : Number(storedCount);
  return zollRolloutPhase(now) === "upcoming" &&
    Number.isInteger(count) && count >= 0 && count < ZOLL_NOTICE_LIMIT;
}
