import {
  addArrestEvent,
  adjustManualArrestEventMinute,
  getEffectiveArrestEvents,
  addAdrenalineTimerResetEvent,
  addCycleTimerResetEvent,
  addShockEvent,
  addNoShockEvent,
  addNoteEvent,
  createArrestSession,
  correctLatestManualArrestEvent,
  endArrestSession,
  endArrestSessionWithOutcome,
  findLatestAdrenalineEvent,
  findLatestAdrenalineTimerAnchorEvent,
  findLatestCorrectableArrestEvent,
  getCorrectedArrestEventIds,
  getAdrenalineReminderSeconds,
  getCurrentCycleProgress,
  getCycleDisplayState,
  getCycleNumber,
  getCycleRemainingSeconds,
  getElapsedSeconds,
  getSecondsSinceLastAdrenaline,
  getSecondsSinceAdrenalineTimerAnchor,
  getLatestCycleTimerResetEvent,
  isAdrenalineReminderDue,
  isPrechargeCueActive,
  resumeArrestSession,
  summarizeArrestSession,
} from "./session";
import { formatArrestEventLabel, VISIBLE_EVENT_BUTTONS } from "../../features/cardiac-resus/presentation";

const START = "2026-07-12T10:00:00.000Z";

describe("CardiacResus session utilities", () => {
  test("creates an active session with a system start event", () => {
    const session = createArrestSession(START);
    expect(session).toMatchObject({
      startedAt: START,
      status: "active",
      cycleDurationSeconds: 120,
      schemaVersion: 1,
    });
    expect(session.events).toHaveLength(1);
    expect(session.events[0]).toMatchObject({ type: "session_started", elapsedSeconds: 0, cycleNumber: 1, source: "system" });
  });

  test("derives elapsed whole seconds from absolute timestamps", () => {
    expect(getElapsedSeconds(START, "2026-07-12T10:00:42.999Z")).toBe(42);
  });

  test.each([[0, 1], [119, 1], [120, 2], [121, 2], [239, 2], [240, 3]])(
    "maps %s seconds to cycle %s",
    (elapsed, cycle) => expect(getCycleNumber(elapsed, 120)).toBe(cycle),
  );

  test("calculates current cycle progress", () => {
    expect(getCurrentCycleProgress(30, 120)).toBe(0.25);
    expect(getCurrentCycleProgress(120, 120)).toBe(0);
  });

  test("adds a timestamped event without mutating the session", () => {
    const session = createArrestSession(START);
    const updated = addArrestEvent(session, "rhythm_check", "2026-07-12T10:02:01.000Z");
    expect(session.events).toHaveLength(1);
    expect(updated.events.at(-1)).toMatchObject({ type: "rhythm_check", elapsedSeconds: 121, cycleNumber: 2, source: "manual" });
  });

  test("ends a session and records a system end event", () => {
    const ended = endArrestSession(createArrestSession(START), "2026-07-12T10:03:00.000Z");
    expect(ended).toMatchObject({ status: "ended", endedAt: "2026-07-12T10:03:00.000Z" });
    expect(ended.events.at(-1)).toMatchObject({ type: "session_ended", elapsedSeconds: 180, source: "system" });
  });

  test("rejects late manual events after a session has ended", () => {
    const ended = endArrestSession(createArrestSession(START), "2026-07-12T10:03:00.000Z");
    expect(addArrestEvent(ended, "adrenaline_given", "2026-07-12T10:03:01.000Z")).toBe(ended);
  });

  test("defensively clamps times before the session start", () => {
    expect(getElapsedSeconds(START, "2026-07-12T09:59:00.000Z")).toBe(0);
    const updated = addArrestEvent(createArrestSession(START), "free_note", "2026-07-12T09:59:00.000Z");
    expect(updated.events.at(-1)).toMatchObject({ occurredAt: START, elapsedSeconds: 0, cycleNumber: 1 });
  });

  test("preserves insertion order for events", () => {
    const first = addArrestEvent(createArrestSession(START), "rhythm_check", "2026-07-12T10:00:10.000Z");
    const second = addArrestEvent(first, "airway_event", "2026-07-12T10:00:20.000Z");
    expect(second.events.map((event) => event.type)).toEqual(["session_started", "rhythm_check", "airway_event"]);
  });

  test("finds the latest adrenaline event and resets elapsed reminder time", () => {
    const first = addArrestEvent(createArrestSession(START), "adrenaline_given", "2026-07-12T10:01:00.000Z");
    const second = addArrestEvent(first, "adrenaline_given", "2026-07-12T10:03:00.000Z");
    expect(findLatestAdrenalineEvent(second)?.occurredAt).toBe("2026-07-12T10:03:00.000Z");
    expect(getSecondsSinceLastAdrenaline(second, "2026-07-12T10:03:20.000Z")).toBe(20);
  });

  test("returns no adrenaline time and no due reminder without an adrenaline event", () => {
    const session = createArrestSession(START);
    expect(findLatestAdrenalineEvent(session)).toBeNull();
    expect(getSecondsSinceLastAdrenaline(session, "2026-07-12T10:10:00.000Z")).toBeNull();
    expect(isAdrenalineReminderDue(session, "2026-07-12T10:10:00.000Z")).toBe(false);
  });

  test.each([[239, false], [240, true], [241, true]])(
    "at %s seconds sets adrenaline reminder due to %s",
    (seconds, due) => {
      const session = addArrestEvent(createArrestSession(START), "adrenaline_given", START);
      expect(getAdrenalineReminderSeconds(session)).toBe(240);
      expect(isAdrenalineReminderDue(session, new Date(new Date(START).getTime() + seconds * 1000))).toBe(due);
    },
  );

  test("summarizes counts, duration, and latest outcome", () => {
    let session = createArrestSession(START);
    session = addArrestEvent(session, "shock_delivered", "2026-07-12T10:00:30.000Z");
    session = addArrestEvent(session, "shock_delivered", "2026-07-12T10:01:00.000Z");
    session = addArrestEvent(session, "adrenaline_given", "2026-07-12T10:01:30.000Z");
    session = addArrestEvent(session, "amiodarone_given", "2026-07-12T10:02:00.000Z");
    session = addArrestEvent(session, "airway_event", "2026-07-12T10:02:30.000Z");
    session = addArrestEvent(session, "rosc", "2026-07-12T10:03:00.000Z");
    session = addArrestEvent(session, "mors", "2026-07-12T10:03:30.000Z");
    const summary = summarizeArrestSession(endArrestSession(session, "2026-07-12T10:04:00.000Z"));
    expect(summary).toEqual({
      durationSeconds: 240,
      shockCount: 2,
      shockVfCount: 0,
      shockPvtCount: 0,
      adrenalineCount: 1,
      amiodaroneCount: 1,
      airwayCount: 1,
      hasRosc: true,
      hasMors: true,
      latestOutcome: "mors",
      totalRecordedEvents: 7,
    });
  });

  test("summarizes an empty session safely when endedAt is missing", () => {
    const session = { ...createArrestSession(START), events: [] };
    expect(summarizeArrestSession(session)).toEqual({
      durationSeconds: 0,
      shockCount: 0,
      shockVfCount: 0,
      shockPvtCount: 0,
      adrenalineCount: 0,
      amiodaroneCount: 0,
      airwayCount: 0,
      hasRosc: false,
      hasMors: false,
      latestOutcome: null,
      totalRecordedEvents: 0,
    });
  });

  test("default visible controls contain only the approved six actions", () => {
    const types = VISIBLE_EVENT_BUTTONS.map((button) => button.type);
    expect(types).toEqual(["shock_delivered", "adrenaline_given", "amiodarone_given", "rosc", "mors", "free_note"]);
  });

  test.each([
    [0, 120, false],
    [104, 16, false],
    [105, 15, true],
    [119, 1, true],
    [120, 120, false],
    [239, 1, true],
    [-5, 120, false],
    [NaN, 120, false],
  ])("at %s seconds has %s remaining and pre-charge=%s", (elapsed, remaining, active) => {
    expect(getCycleRemainingSeconds(elapsed, 120)).toBe(remaining);
    expect(isPrechargeCueActive(elapsed, 120)).toBe(active);
  });

  test.each(["VF", "pVT"] as const)("stores and formats a %s shock", (rhythm) => {
    const session = addShockEvent(createArrestSession(START), rhythm, "2026-07-12T10:01:00.000Z");
    const shock = session.events.at(-1)!;
    expect(shock.metadata).toMatchObject({ shockRhythm: rhythm, cycleNumberAtReset: 1 });
    expect(formatArrestEventLabel(shock)).toBe(`Stød afgivet · ${rhythm}`);
    const summary = summarizeArrestSession(session);
    expect(summary.shockCount).toBe(1);
    expect(summary.shockVfCount).toBe(rhythm === "VF" ? 1 : 0);
    expect(summary.shockPvtCount).toBe(rhythm === "pVT" ? 1 : 0);
  });

  test("stores trimmed note text and ignores an empty note", () => {
    const session = createArrestSession(START);
    const unchanged = addNoteEvent(session, "   ", "2026-07-12T10:01:00.000Z");
    expect(unchanged).toBe(session);
    const updated = addNoteEvent(session, "  Teamledernote  ", "2026-07-12T10:01:00.000Z");
    expect(updated.events.at(-1)).toMatchObject({ type: "free_note", note: "Teamledernote" });
  });

  test.each(["rosc", "mors"] as const)("records %s and ends the session", (outcome) => {
    const ended = endArrestSessionWithOutcome(createArrestSession(START), outcome, "2026-07-12T10:04:00.000Z");
    expect(ended.status).toBe("ended");
    expect(ended.endedAt).toBe("2026-07-12T10:04:00.000Z");
    expect(summarizeArrestSession(ended).latestOutcome).toBe(outcome);
  });

  test("latest outcome follows chronological event order", () => {
    let session = addArrestEvent(createArrestSession(START), "mors", "2026-07-12T10:03:00.000Z");
    session = addArrestEvent(session, "rosc", "2026-07-12T10:04:00.000Z");
    expect(summarizeArrestSession(session).latestOutcome).toBe("rosc");
  });

  test("resumes an ended session while preserving events and clearing endedAt", () => {
    const ended = endArrestSession(createArrestSession(START), "2026-07-12T10:04:00.000Z");
    const resumed = resumeArrestSession(ended);
    expect(resumed.status).toBe("active");
    expect(resumed.endedAt).toBeUndefined();
    expect(resumed.events).toEqual(ended.events);
  });

  test("uses original elapsed time when no cycle reset exists", () => {
    const state = getCycleDisplayState(createArrestSession(START), "2026-07-12T10:03:40.000Z");
    expect(state).toEqual({
      cycleNumber: 2,
      elapsedInCycleSeconds: 100,
      remainingSeconds: 20,
      progress: 100 / 120,
      prechargeCueActive: false,
    });
  });

  test("resets cycle phase while preserving cycle number and total elapsed time", () => {
    const original = createArrestSession(START);
    const resetAt = "2026-07-12T10:03:40.000Z";
    const reset = addCycleTimerResetEvent(original, resetAt);
    expect(getElapsedSeconds(reset.startedAt, resetAt)).toBe(220);
    expect(getLatestCycleTimerResetEvent(reset)).toMatchObject({
      type: "cycle_timer_reset",
      metadata: { cycleNumberAtReset: 2 },
    });
    expect(getCycleDisplayState(reset, resetAt)).toMatchObject({ cycleNumber: 2, elapsedInCycleSeconds: 0, remainingSeconds: 120, progress: 0 });
    expect(getCycleDisplayState(reset, "2026-07-12T10:05:39.000Z")).toMatchObject({ cycleNumber: 2, elapsedInCycleSeconds: 119, remainingSeconds: 1 });
    expect(getCycleDisplayState(reset, "2026-07-12T10:05:40.000Z")).toMatchObject({ cycleNumber: 3, elapsedInCycleSeconds: 0, remainingSeconds: 120 });
    expect(formatArrestEventLabel(reset.events.at(-1)!)).toBe("Cyklustimer nulstillet");
  });

  test("pre-charge cue follows reset-adjusted cycle phase", () => {
    const session = createArrestSession(START);
    const nearEnd = "2026-07-12T10:01:59.000Z";
    expect(getCycleDisplayState(session, nearEnd).prechargeCueActive).toBe(true);
    const reset = addCycleTimerResetEvent(session, nearEnd);
    expect(getCycleDisplayState(reset, nearEnd).prechargeCueActive).toBe(false);
    expect(getCycleDisplayState(reset, "2026-07-12T10:03:44.000Z").prechargeCueActive).toBe(true);
  });

  test("adrenaline timer reset becomes the latest anchor without increasing adrenaline count", () => {
    let session = addArrestEvent(createArrestSession(START), "adrenaline_given", "2026-07-12T10:01:00.000Z");
    session = addAdrenalineTimerResetEvent(session, "2026-07-12T10:03:00.000Z");
    expect(findLatestAdrenalineTimerAnchorEvent(session)).toMatchObject({ type: "adrenaline_timer_reset" });
    expect(getSecondsSinceAdrenalineTimerAnchor(session, "2026-07-12T10:03:20.000Z")).toBe(20);
    expect(isAdrenalineReminderDue(session, "2026-07-12T10:06:59.000Z")).toBe(false);
    expect(isAdrenalineReminderDue(session, "2026-07-12T10:07:00.000Z")).toBe(true);
    expect(summarizeArrestSession(session).adrenalineCount).toBe(1);
    expect(formatArrestEventLabel(session.events.at(-1)!)).toBe("Adrenalin-timer nulstillet");
  });

  test("does not create an adrenaline timer reset before a timer anchor exists", () => {
    const session = createArrestSession(START);
    expect(findLatestAdrenalineTimerAnchorEvent(session)).toBeNull();
    expect(getSecondsSinceAdrenalineTimerAnchor(session, "2026-07-12T10:03:00.000Z")).toBeNull();
    expect(addAdrenalineTimerResetEvent(session, "2026-07-12T10:03:00.000Z")).toBe(session);
  });

  test("timer resets do not affect clinical summary counts", () => {
    let session = addArrestEvent(createArrestSession(START), "adrenaline_given", "2026-07-12T10:01:00.000Z");
    session = addCycleTimerResetEvent(session, "2026-07-12T10:01:30.000Z");
    session = addAdrenalineTimerResetEvent(session, "2026-07-12T10:02:00.000Z");
    expect(summarizeArrestSession(session)).toMatchObject({
      shockCount: 0,
      adrenalineCount: 1,
      amiodaroneCount: 0,
      hasRosc: false,
      hasMors: false,
      totalRecordedEvents: 3,
    });
  });

  test("suppresses an identical rapid manual tap but accepts a later event", () => {
    let session = addArrestEvent(createArrestSession(START), "adrenaline_given", "2026-07-12T10:01:00.000Z");
    const duplicate = addArrestEvent(session, "adrenaline_given", "2026-07-12T10:01:00.500Z");
    expect(duplicate).toBe(session);
    session = addArrestEvent(session, "adrenaline_given", "2026-07-12T10:01:01.000Z");
    expect(summarizeArrestSession(session).adrenalineCount).toBe(2);
  });

  test("accepts different medication events in rapid succession", () => {
    let session = addArrestEvent(createArrestSession(START), "adrenaline_given", "2026-07-12T10:01:00.000Z");
    session = addArrestEvent(session, "amiodarone_given", "2026-07-12T10:01:00.100Z");
    expect(summarizeArrestSession(session)).toMatchObject({ adrenalineCount: 1, amiodaroneCount: 1 });
  });

  test("accepts a shock followed rapidly by another event", () => {
    let session = addShockEvent(createArrestSession(START), "VF", "2026-07-12T10:01:00.000Z");
    session = addArrestEvent(session, "adrenaline_given", "2026-07-12T10:01:00.100Z");
    expect(session.events.slice(-2).map((event) => event.type)).toEqual(["shock_delivered", "adrenaline_given"]);
  });

  test("treats shock rhythm as part of rapid-event identity", () => {
    let session = addShockEvent(createArrestSession(START), "VF", "2026-07-12T10:01:00.000Z");
    session = addShockEvent(session, "pVT", "2026-07-12T10:01:00.100Z");
    expect(summarizeArrestSession(session)).toMatchObject({ shockCount: 2, shockVfCount: 1, shockPvtCount: 1 });
  });

  test("correction is append-only and removes the target from clinical state", () => {
    let session = addShockEvent(createArrestSession(START), "VF", "2026-07-12T10:01:00.000Z");
    const shockId = session.events.at(-1)!.id;
    session = correctLatestManualArrestEvent(session, "2026-07-12T10:01:10.000Z");
    expect(session.events.at(-1)).toMatchObject({ type: "event_correction", correctedEventId: shockId });
    expect(session.events.some((event) => event.id === shockId)).toBe(true);
    expect(getCorrectedArrestEventIds(session)).toEqual(new Set([shockId]));
    expect(summarizeArrestSession(session)).toMatchObject({ shockCount: 0, totalRecordedEvents: 0 });
    expect(findLatestCorrectableArrestEvent(session)).toBeNull();
  });

  test.each([
    ["adrenaline_given", "adrenalineCount"],
    ["amiodarone_given", "amiodaroneCount"],
    ["airway_event", "airwayCount"],
  ] as const)("correcting %s removes it from %s", (type, countKey) => {
    let session = addArrestEvent(createArrestSession(START), type, "2026-07-12T10:01:00.000Z");
    session = correctLatestManualArrestEvent(session, "2026-07-12T10:01:10.000Z");
    expect(summarizeArrestSession(session)[countKey]).toBe(0);
  });

  test("correcting the newest event exposes the previous one as the next correctable entry", () => {
    let session = addArrestEvent(createArrestSession(START), "adrenaline_given", "2026-07-12T10:01:00.000Z");
    session = addArrestEvent(session, "amiodarone_given", "2026-07-12T10:02:00.000Z");
    session = correctLatestManualArrestEvent(session, "2026-07-12T10:02:10.000Z");
    expect(findLatestCorrectableArrestEvent(session)?.type).toBe("adrenaline_given");
  });

  test("correcting a timer anchor restores the previous absolute-time anchor", () => {
    let session = addArrestEvent(createArrestSession(START), "adrenaline_given", "2026-07-12T10:01:00.000Z");
    session = addAdrenalineTimerResetEvent(session, "2026-07-12T10:03:00.000Z");
    session = correctLatestManualArrestEvent(session, "2026-07-12T10:03:10.000Z");
    expect(getSecondsSinceAdrenalineTimerAnchor(session, "2026-07-12T10:04:00.000Z")).toBe(180);
  });
});

describe("Whole-minute cardiac time adjustments", () => {
  test("setting a HLR timer to one minute changes its phase, not the total session time", () => {
    const session = createArrestSession(START);
    const now = "2026-07-12T10:03:30.000Z";
    const adjusted = addCycleTimerResetEvent(session, now, 1);
    expect(adjusted.events.at(-1)).toMatchObject({
      type: "cycle_timer_reset",
      occurredAt: now,
      metadata: { timerElapsedSeconds: 60 },
    });
    expect(getCycleDisplayState(adjusted, now).elapsedInCycleSeconds).toBe(60);
    expect(getCycleDisplayState(adjusted, "2026-07-12T10:04:00.000Z").elapsedInCycleSeconds).toBe(90);
    expect(getElapsedSeconds(adjusted.startedAt, now)).toBe(210);
    expect(getCycleDisplayState(addCycleTimerResetEvent(session, now), now).elapsedInCycleSeconds).toBe(0);
  });

  test("adrenaline timer can be adjusted without recording a medication dose", () => {
    const dose = addArrestEvent(createArrestSession(START), "adrenaline_given", "2026-07-12T10:01:00.000Z");
    const reset = addAdrenalineTimerResetEvent(dose, "2026-07-12T10:03:00.000Z", 3);
    expect(getSecondsSinceAdrenalineTimerAnchor(reset, "2026-07-12T10:03:00.000Z")).toBe(180);
    expect(getSecondsSinceAdrenalineTimerAnchor(reset, "2026-07-12T10:04:00.000Z")).toBe(240);
    expect(summarizeArrestSession(reset).adrenalineCount).toBe(1);
    expect(addAdrenalineTimerResetEvent(dose, "2026-07-12T10:03:00.000Z", 11)).toBe(dose);
  });

  test("adjusts a shock clock time with append-only correction and preserves VF attribution", () => {
    const session = addShockEvent(createArrestSession(START), "VF", "2026-07-12T10:03:28.000Z");
    const original = session.events.at(-1)!;
    const adjusted = adjustManualArrestEventMinute(session, original.id, 1, "2026-07-12T10:05:00.000Z");
    expect(session.events).toHaveLength(2);
    expect(adjusted.events).toHaveLength(4);
    expect(getCorrectedArrestEventIds(adjusted).has(original.id)).toBe(true);
    const effective = getEffectiveArrestEvents(adjusted).filter((e) => e.type === "shock_delivered");
    expect(effective).toHaveLength(1);
    expect(effective[0]).toMatchObject({
      occurredAt: "2026-07-12T10:01:00.000Z",
      elapsedSeconds: 60,
      metadata: { shockRhythm: "VF" },
    });
    expect(summarizeArrestSession(adjusted)).toMatchObject({ shockCount: 1, shockVfCount: 1, totalRecordedEvents: 1 });
  });

  test("preserves free text and rejects changes to corrected, system or future events", () => {
    const session = addNoteEvent(createArrestSession(START), "Non-identifying note", "2026-07-12T10:02:35.000Z");
    const original = session.events.at(-1)!;
    const now = "2026-07-12T10:04:00.000Z";
    expect(adjustManualArrestEventMinute(session, session.events[0].id, 1, now)).toBe(session);
    expect(adjustManualArrestEventMinute(session, original.id, 10, now)).toBe(session);
    expect(adjustManualArrestEventMinute(session, original.id, -1, now)).toBe(session);
    const adjusted = adjustManualArrestEventMinute(session, original.id, 1, now);
    expect(getEffectiveArrestEvents(adjusted).find((e) => e.type === "free_note")?.note).toBe("Non-identifying note");
    expect(adjustManualArrestEventMinute(adjusted, original.id, 2, now)).toBe(adjusted);
    expect(adjustManualArrestEventMinute(endArrestSession(session, now), original.id, 1, now)).toHaveProperty("status", "ended");
  });
});

test("shock and explicit no-shock reset HLR without resetting adrenaline or inflating counts",()=>{let s=addArrestEvent(createArrestSession("2026-07-12T10:00:00Z"),"adrenaline_given","2026-07-12T10:00:10Z");s=addShockEvent(s,"VF","2026-07-12T10:01:00Z");expect(getCycleDisplayState(s,"2026-07-12T10:01:15Z").elapsedInCycleSeconds).toBe(15);s=addNoShockEvent(s,"2026-07-12T10:02:00Z");expect(getCycleDisplayState(s,"2026-07-12T10:02:05Z").elapsedInCycleSeconds).toBe(5);expect(getSecondsSinceAdrenalineTimerAnchor(s,"2026-07-12T10:02:05Z")).toBe(115);expect(summarizeArrestSession(s).shockCount).toBe(1);s=correctLatestManualArrestEvent(s,"2026-07-12T10:02:06Z");expect(getCycleDisplayState(s,"2026-07-12T10:02:06Z").elapsedInCycleSeconds).toBe(66);});

test("rhythm registrations within 15 seconds of automatic or manual cycle reset do not reset again",()=>{const initial=createArrestSession(0);for(const offset of [0,15,120,135,240,255]){const s=addShockEvent(initial,"VF",offset*1000);expect(summarizeArrestSession(s).shockCount).toBe(1);expect(getCycleDisplayState(s,offset*1000).elapsedInCycleSeconds).toBe(offset%120);expect(s.events.at(-1)?.metadata?.cycleNumberAtReset).toBeUndefined();}for(const offset of [16,119,136,256]){const s=addNoShockEvent(initial,offset*1000);expect(getCycleDisplayState(s,offset*1000).elapsedInCycleSeconds).toBe(0);expect(s.events.at(-1)?.metadata?.cycleNumberAtReset).toBeDefined();}const reset=addCycleTimerResetEvent(initial,70000);const late=addNoShockEvent(reset,85000);expect(getCycleDisplayState(late,85000).elapsedInCycleSeconds).toBe(15);expect(late.events.at(-1)?.metadata?.cycleNumberAtReset).toBeUndefined();const next=addShockEvent(late,"pVT",86000);expect(getCycleDisplayState(next,86000).elapsedInCycleSeconds).toBe(0);expect(getCycleDisplayState(correctLatestManualArrestEvent(next,87000),87000).elapsedInCycleSeconds).toBe(17);});
