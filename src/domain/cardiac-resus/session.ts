export const DEFAULT_CYCLE_DURATION_SECONDS = 120;
export const ADRENALINE_REMINDER_CYCLES = 2;
export const RAPID_EVENT_GUARD_MILLISECONDS = 800;

export type ArrestEventType =
  | "session_started"
  | "rhythm_check"
  | "shock_delivered"
  | "cpr_cycle_marker"
  | "cycle_timer_reset"
  | "adrenaline_given"
  | "adrenaline_timer_reset"
  | "amiodarone_given"
  | "airway_event"
  | "rosc"
  | "re_arrest"
  | "mors"
  | "transport_decision"
  | "physician_instruction"
  | "free_note"
  | "event_correction"
  | "session_ended";

export type ShockRhythm = "VF" | "pVT";
export type NonShockRhythm = "ASYS" | "PEA";

export type ArrestEvent = {
  id: string;
  type: ArrestEventType;
  occurredAt: string;
  elapsedSeconds: number;
  cycleNumber: number;
  note?: string;
  source: "manual" | "system";
  correctedEventId?: string;
  metadata?: {
    shockRhythm?: ShockRhythm;
    nonShockRhythm?: NonShockRhythm;
    cycleNumberAtReset?: number;
    timerElapsedSeconds?: number;
  };
};

export type ArrestSession = {
  id: string;
  startedAt: string;
  endedAt?: string;
  status: "active" | "ended";
  cycleDurationSeconds: number;
  events: ArrestEvent[];
  schemaVersion: 1;
};

export type ArrestSessionSummary = {
  durationSeconds: number;
  shockCount: number;
  shockVfCount: number;
  shockPvtCount: number;
  adrenalineCount: number;
  amiodaroneCount: number;
  airwayCount: number;
  hasRosc: boolean;
  hasMors: boolean;
  latestOutcome: "rosc" | "mors" | null;
  totalRecordedEvents: number;
};

export type CycleDisplayState = {
  cycleNumber: number;
  elapsedInCycleSeconds: number;
  remainingSeconds: number;
  progress: number;
  prechargeCueActive: boolean;
};

type TimeValue = Date | string | number;

function toTimestamp(value: TimeValue): number | null {
  const timestamp = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

function makeId(prefix: string, timestamp: number): string {
  return `${prefix}-${timestamp}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getElapsedSeconds(startedAt: TimeValue, now: TimeValue): number {
  const start = toTimestamp(startedAt);
  const current = toTimestamp(now);
  if (start === null || current === null || current <= start) return 0;
  return Math.floor((current - start) / 1000);
}

export function getCycleNumber(elapsedSeconds: number, cycleDurationSeconds: number): number {
  const elapsed = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  const duration = Number.isFinite(cycleDurationSeconds) && cycleDurationSeconds > 0
    ? cycleDurationSeconds
    : DEFAULT_CYCLE_DURATION_SECONDS;
  return Math.floor(elapsed / duration) + 1;
}

export function getCurrentCycleProgress(elapsedSeconds: number, cycleDurationSeconds: number): number {
  const elapsed = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  const duration = Number.isFinite(cycleDurationSeconds) && cycleDurationSeconds > 0
    ? cycleDurationSeconds
    : DEFAULT_CYCLE_DURATION_SECONDS;
  return (elapsed % duration) / duration;
}

export function getCycleRemainingSeconds(elapsedSeconds: number, cycleDurationSeconds: number): number {
  const elapsed = Number.isFinite(elapsedSeconds) ? Math.max(0, Math.floor(elapsedSeconds)) : 0;
  const duration = Number.isFinite(cycleDurationSeconds) && cycleDurationSeconds > 0
    ? Math.floor(cycleDurationSeconds)
    : DEFAULT_CYCLE_DURATION_SECONDS;
  const position = elapsed % duration;
  return position === 0 ? duration : duration - position;
}

export function isPrechargeCueActive(
  elapsedSeconds: number,
  cycleDurationSeconds: number,
  cueWindowSeconds = 15,
): boolean {
  const window = Number.isFinite(cueWindowSeconds) ? Math.max(0, cueWindowSeconds) : 15;
  const remaining = getCycleRemainingSeconds(elapsedSeconds, cycleDurationSeconds);
  return remaining > 0 && remaining <= window;
}

export function getLatestCycleTimerResetEvent(session: ArrestSession): ArrestEvent | null {
  return getEffectiveArrestEvents(session).reduce<ArrestEvent | null>((latest, event) => {
    if (event.type !== "cycle_timer_reset" && event.type !== "re_arrest" && !((event.type === "shock_delivered" || event.type === "rhythm_check") && event.metadata?.cycleNumberAtReset)) return latest;
    if (!latest) return event;
    return (toTimestamp(event.occurredAt) ?? 0) >= (toTimestamp(latest.occurredAt) ?? 0) ? event : latest;
  }, null);
}

export function getCycleDisplayState(session: ArrestSession, now: TimeValue): CycleDisplayState {
  const duration = Number.isFinite(session.cycleDurationSeconds) && session.cycleDurationSeconds > 0
    ? Math.floor(session.cycleDurationSeconds)
    : DEFAULT_CYCLE_DURATION_SECONDS;
  const reset = getLatestCycleTimerResetEvent(session);
  const anchorElapsed = reset
    ? getElapsedSeconds(reset.occurredAt, now) + Math.max(0, Math.floor(reset.metadata?.timerElapsedSeconds ?? 0))
    : getElapsedSeconds(session.startedAt, now);
  const elapsedInCycleSeconds = anchorElapsed % duration;
  const cyclesAfterAnchor = Math.floor(anchorElapsed / duration);
  const baseCycleNumber = reset?.metadata?.cycleNumberAtReset && reset.metadata.cycleNumberAtReset > 0
    ? Math.floor(reset.metadata.cycleNumberAtReset)
    : 1;
  const cycleNumber = reset
    ? baseCycleNumber + cyclesAfterAnchor
    : getCycleNumber(anchorElapsed, duration);
  const remainingSeconds = getCycleRemainingSeconds(elapsedInCycleSeconds, duration);

  return {
    cycleNumber,
    elapsedInCycleSeconds,
    remainingSeconds,
    progress: elapsedInCycleSeconds / duration,
    prechargeCueActive: isPrechargeCueActive(elapsedInCycleSeconds, duration),
  };
}

export function findLatestAdrenalineEvent(session: ArrestSession): ArrestEvent | null {
  return getEffectiveArrestEvents(session).reduce<ArrestEvent | null>((latest, event) => {
    if (event.type !== "adrenaline_given") return latest;
    if (!latest) return event;
    const latestTime = toTimestamp(latest.occurredAt) ?? 0;
    const eventTime = toTimestamp(event.occurredAt) ?? 0;
    return eventTime >= latestTime ? event : latest;
  }, null);
}

export function findLatestAdrenalineTimerAnchorEvent(session: ArrestSession): ArrestEvent | null {
  return getEffectiveArrestEvents(session).reduce<ArrestEvent | null>((latest, event) => {
    if (event.type !== "adrenaline_given" && event.type !== "adrenaline_timer_reset") return latest;
    if (!latest) return event;
    return (toTimestamp(event.occurredAt) ?? 0) >= (toTimestamp(latest.occurredAt) ?? 0) ? event : latest;
  }, null);
}

export function getSecondsSinceLastAdrenaline(session: ArrestSession, now: TimeValue): number | null {
  const latest = findLatestAdrenalineEvent(session);
  return latest ? getElapsedSeconds(latest.occurredAt, now) : null;
}

export function getSecondsSinceAdrenalineTimerAnchor(session: ArrestSession, now: TimeValue): number | null {
  const latest = findLatestAdrenalineTimerAnchorEvent(session);
  return latest
    ? getElapsedSeconds(latest.occurredAt, now) +
      (latest.type === "adrenaline_timer_reset" ? Math.max(0, Math.floor(latest.metadata?.timerElapsedSeconds ?? 0)) : 0)
    : null;
}

export function getAdrenalineReminderSeconds(session: ArrestSession): number {
  const cycleDuration = Number.isFinite(session.cycleDurationSeconds) && session.cycleDurationSeconds > 0
    ? session.cycleDurationSeconds
    : DEFAULT_CYCLE_DURATION_SECONDS;
  return cycleDuration * ADRENALINE_REMINDER_CYCLES;
}

export function isAdrenalineReminderDue(session: ArrestSession, now: TimeValue): boolean {
  const secondsSince = getSecondsSinceAdrenalineTimerAnchor(session, now);
  return secondsSince !== null && secondsSince >= getAdrenalineReminderSeconds(session);
}

export function summarizeArrestSession(session: ArrestSession): ArrestSessionSummary {
  const effectiveEvents = getEffectiveArrestEvents(session);
  const count = (type: ArrestEventType) => effectiveEvents.filter((event) => event.type === type).length;
  const lastEventAt = session.events.reduce<string | undefined>((latest, event) => {
    if (!latest) return event.occurredAt;
    return (toTimestamp(event.occurredAt) ?? 0) >= (toTimestamp(latest) ?? 0) ? event.occurredAt : latest;
  }, undefined);
  const outcomes = effectiveEvents.filter((event) => event.type === "rosc" || event.type === "mors" || event.type === "re_arrest");
  const latestOutcomeEvent = outcomes.reduce<ArrestEvent | null>((latest, event) => {
    if (!latest) return event;
    return (toTimestamp(event.occurredAt) ?? 0) >= (toTimestamp(latest.occurredAt) ?? 0) ? event : latest;
  }, null);

  return {
    durationSeconds: getElapsedSeconds(session.startedAt, session.endedAt ?? lastEventAt ?? session.startedAt),
    shockCount: count("shock_delivered"),
    shockVfCount: effectiveEvents.filter((event) => event.type === "shock_delivered" && event.metadata?.shockRhythm === "VF").length,
    shockPvtCount: effectiveEvents.filter((event) => event.type === "shock_delivered" && event.metadata?.shockRhythm === "pVT").length,
    adrenalineCount: count("adrenaline_given"),
    amiodaroneCount: count("amiodarone_given"),
    airwayCount: count("airway_event"),
    hasRosc: count("rosc") > 0,
    hasMors: count("mors") > 0,
    latestOutcome: latestOutcomeEvent?.type === "rosc" || latestOutcomeEvent?.type === "mors"
      ? latestOutcomeEvent.type
      : null,
    totalRecordedEvents: effectiveEvents.filter((event) => event.source === "manual" && event.type !== "event_correction").length,
  };
}

export function createArrestSession(now: TimeValue): ArrestSession {
  const timestamp = toTimestamp(now) ?? Date.now();
  const startedAt = new Date(timestamp).toISOString();
  const session: ArrestSession = {
    id: makeId("arrest", timestamp),
    startedAt,
    status: "active",
    cycleDurationSeconds: DEFAULT_CYCLE_DURATION_SECONDS,
    events: [],
    schemaVersion: 1,
  };
  return addArrestEvent(session, "session_started", timestamp, undefined, "system");
}

export function addArrestEvent(
  session: ArrestSession,
  type: ArrestEventType,
  now: TimeValue,
  note?: string,
  source: ArrestEvent["source"] = "manual",
  metadata?: ArrestEvent["metadata"],
): ArrestSession {
  if (session.status === "ended" && source === "manual") return session;
  const startTimestamp = toTimestamp(session.startedAt) ?? 0;
  const requestedTimestamp = toTimestamp(now) ?? startTimestamp;
  const timestamp = Math.max(startTimestamp, requestedTimestamp);
  const elapsedSeconds = getElapsedSeconds(session.startedAt, timestamp);
  const trimmedNote = note?.trim();
  const previous = session.events.at(-1);
  if (
    source === "manual" &&
    type !== "event_correction" &&
    previous?.source === "manual" &&
    previous.type === type &&
    timestamp - (toTimestamp(previous.occurredAt) ?? 0) < RAPID_EVENT_GUARD_MILLISECONDS &&
    (previous.note ?? "") === (trimmedNote ?? "") &&
    (previous.metadata?.shockRhythm ?? null) === (metadata?.shockRhythm ?? null) &&
    (previous.metadata?.nonShockRhythm ?? null) === (metadata?.nonShockRhythm ?? null)
  ) {
    return session;
  }
  const event: ArrestEvent = {
    id: makeId("event", timestamp),
    type,
    occurredAt: new Date(timestamp).toISOString(),
    elapsedSeconds,
    cycleNumber: getCycleNumber(elapsedSeconds, session.cycleDurationSeconds),
    source,
    ...(trimmedNote ? { note: trimmedNote } : {}),
    ...(metadata ? { metadata } : {}),
  };
  return { ...session, events: [...session.events, event] };
}

export function getEffectiveArrestEvents(session: ArrestSession): ArrestEvent[] {
  const correctedIds = getCorrectedArrestEventIds(session);
  return session.events.filter((event) => !correctedIds.has(event.id));
}

export function getCorrectedArrestEventIds(session: ArrestSession): Set<string> {
  return new Set(
    session.events.flatMap((event) => event.type === "event_correction" && event.correctedEventId ? [event.correctedEventId] : []),
  );
}

export function findLatestCorrectableArrestEvent(session: ArrestSession): ArrestEvent | null {
  if (session.status !== "active") return null;
  return [...getEffectiveArrestEvents(session)].reverse().find(
    (event) => event.source === "manual" && event.type !== "event_correction",
  ) ?? null;
}

export function correctLatestManualArrestEvent(
  session: ArrestSession,
  now: TimeValue,
): ArrestSession {
  const target = findLatestCorrectableArrestEvent(session);
  if (!target) return session;
  const corrected = addArrestEvent(
    session,
    "event_correction",
    now,
    "Seneste registrering markeret som rettet",
  );
  const correction = corrected.events.at(-1);
  if (!correction || correction.type !== "event_correction") return session;
  return {
    ...corrected,
    events: [
      ...corrected.events.slice(0, -1),
      { ...correction, correctedEventId: target.id },
    ],
  };
}

export const RHYTHM_RESET_GRACE_SECONDS = 15;

function rhythmResetMetadata(session: ArrestSession, now: TimeValue): { cycleNumberAtReset?: number } {
  const display = getCycleDisplayState(session, now);
  return display.elapsedInCycleSeconds <= RHYTHM_RESET_GRACE_SECONDS ? {} : { cycleNumberAtReset: display.cycleNumber };
}

export function addShockEvent(
  session: ArrestSession,
  rhythm: ShockRhythm,
  now: TimeValue,
): ArrestSession {
  return addArrestEvent(session, "shock_delivered", now, undefined, "manual", { shockRhythm: rhythm, ...rhythmResetMetadata(session, now) });
}

export function addNoShockEvent(session: ArrestSession, now: TimeValue, rhythm?: NonShockRhythm): ArrestSession {
  const metadata = { ...rhythmResetMetadata(session, now), ...(rhythm ? { nonShockRhythm: rhythm } : {}) };
  return addArrestEvent(session, "rhythm_check", now, "Stød ikke afgivet", "manual", metadata.cycleNumberAtReset === undefined && !rhythm ? undefined : metadata);
}

export function addNoteEvent(
  session: ArrestSession,
  note: string,
  now: TimeValue,
): ArrestSession {
  return note.trim() ? addArrestEvent(session, "free_note", now, note) : session;
}

/** A displayed timer may be set to N whole minutes elapsed without moving the
 * recorded reset timestamp or the total session start. Older reset events with
 * no offset continue to mean 0 minutes elapsed.
 */
export function addCycleTimerResetEvent(session: ArrestSession, now: TimeValue, elapsedMinutes = 0): ArrestSession {
  if (!Number.isInteger(elapsedMinutes) || elapsedMinutes < 0 || elapsedMinutes > 10) return session;
  const display = getCycleDisplayState(session, now);
  return addArrestEvent(session, "cycle_timer_reset", now, undefined, "manual", {
    cycleNumberAtReset: display.cycleNumber,
    timerElapsedSeconds: elapsedMinutes * 60,
  });
}

export function addAdrenalineTimerResetEvent(session: ArrestSession, now: TimeValue, elapsedMinutes = 0): ArrestSession {
  if (!Number.isInteger(elapsedMinutes) || elapsedMinutes < 0 || elapsedMinutes > 10) return session;
  if (!findLatestAdrenalineTimerAnchorEvent(session)) return session;
  return addArrestEvent(session, "adrenaline_timer_reset", now, undefined, "manual", {
    timerElapsedSeconds: elapsedMinutes * 60,
  });
}

/** Correct a manual log timestamp without deleting clinical history.
 * Append a correction referencing the original event, then a replacement
 * with preserved label/note/rhythm metadata at the user-selected minute.
 */
export function adjustManualArrestEventMinute(
  session: ArrestSession,
  eventId: string,
  elapsedMinutes: number,
  now: TimeValue,
): ArrestSession {
  if (session.status !== "active" || !Number.isInteger(elapsedMinutes) || elapsedMinutes < 0) return session;
  const target = getEffectiveArrestEvents(session).find((event) => event.id === eventId);
  if (!target || target.source !== "manual" ||
      target.type === "event_correction" ||
      target.type === "cycle_timer_reset" ||
      target.type === "adrenaline_timer_reset") return session;

  const started = toTimestamp(session.startedAt);
  const current = toTimestamp(now);
  if (started === null || current === null) return session;
  const selectedAt = started + elapsedMinutes * 60000;
  if (selectedAt > current || !Number.isFinite(selectedAt)) return session;

  const withCorrection = addArrestEvent(session, "event_correction", now, "Tid justeret");
  const correction = withCorrection.events.at(-1);
  if (correction?.type !== "event_correction") return session;
  const marked = {
    ...withCorrection,
    events: [...withCorrection.events.slice(0, -1), { ...correction, correctedEventId: target.id }],
  };
  return addArrestEvent(marked, target.type, selectedAt, target.note, "manual", target.metadata);
}

export function endArrestSession(session: ArrestSession, now: TimeValue): ArrestSession {
  if (session.status === "ended") return session;
  const withEndEvent = addArrestEvent(session, "session_ended", now, undefined, "system");
  const endedAt = withEndEvent.events.at(-1)?.occurredAt ?? session.startedAt;
  return { ...withEndEvent, status: "ended", endedAt };
}

export function endArrestSessionWithOutcome(
  session: ArrestSession,
  outcome: "rosc" | "mors",
  now: TimeValue,
): ArrestSession {
  return endArrestSession(addArrestEvent(session, outcome, now), now);
}

export function resumeArrestSession(session: ArrestSession): ArrestSession {
  const { endedAt: _endedAt, ...rest } = session;
  return { ...rest, status: "active" };
}
