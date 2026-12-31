// Neither a changed wall clock nor a monotonic timer that stopped in sleep
// establishes elapsed time. Keep a single non-reversing timeline from onset.
// On disagreement suppress cues and flag the timeline until a new session.
export function monotonicNow(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : NaN;
}

export function createSessionClock(start = Date.now(), anchor = monotonicNow()) {
  let previous = start;
  let uncertain = !Number.isFinite(anchor);
  return (wall = Date.now(), monotonic = monotonicNow()) => {
    const estimate = start + Math.floor(monotonic - anchor);
    const next = Number.isFinite(estimate) ? estimate : wall;
    uncertain ||=
      !Number.isFinite(estimate) || !Number.isFinite(wall) || next < previous || Math.abs(next - wall) > 2000;
    previous = Math.max(previous, Number.isFinite(next) ? next : previous);
    return { now: previous, uncertain };
  };
}
