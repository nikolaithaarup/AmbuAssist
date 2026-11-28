import { createArrestSession, summarizeArrestSession, addCycleTimerResetEvent, endArrestSession } from "./session";
import { applyWatchCommand, watchSnapshot } from "./watchPreview";
const start = Date.parse("2026-01-01T12:00:00Z");
const id = "12345678-1234-4234-8234-123456789abc";
test("watch events are timestamped and idempotent", () => {
  const s = createArrestSession(start);
  const command = { id, action: "adrenaline" as const, occurredAt: start + 120000 };
  const next = applyWatchCommand(s, command, start + 121000);
  expect(summarizeArrestSession(next).adrenalineCount).toBe(1);
  expect(next.events.at(-1)?.occurredAt).toBe(new Date(command.occurredAt).toISOString());
  expect(applyWatchCommand(next, command, start + 122000)).toBe(next);
  expect(watchSnapshot(next).adrenalineAnchor).toBe(command.occurredAt);
});
test("no shock is documented without increasing shock count", () => {
  const s = createArrestSession(start);
  const next = applyWatchCommand(s, { id, action: "no_shock", occurredAt: start + 3000 }, start + 4000);
  expect(summarizeArrestSession(next).shockCount).toBe(0);
  expect(next.events.at(-1)?.note).toContain("Stød ikke afgivet");
});
test("shock retains rhythm and ended sessions reject remote input", () => {
  const s = createArrestSession(start);
  const command = { id, action: "shock_pvt" as const, occurredAt: start + 3000 };
  expect(summarizeArrestSession(applyWatchCommand(s, command, start + 4000)).shockPvtCount).toBe(1);
  const ended = endArrestSession(s, start + 4000);
  expect(applyWatchCommand(ended, command, start + 5000)).toBe(ended);
});
test("timer adjustment mirrors existing domain anchor", () => {
  const s = addCycleTimerResetEvent(createArrestSession(start), start + 130000, 1);
  expect(watchSnapshot(s).cycleAnchor).toBe(start + 70000);
});
