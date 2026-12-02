import {
  getEffectiveArrestEvents,
  getElapsedSeconds,
  summarizeArrestSession,
  type ArrestEvent,
  type ArrestEventType,
  type ArrestSession,
} from "../../domain/cardiac-resus/session";

export const EVENT_LABELS_DA: Record<ArrestEventType, string> = {
  session_started: "Session startet",
  rhythm_check: "Rytmetjek registreret",
  shock_delivered: "Stød afgivet",
  cpr_cycle_marker: "HLR-cyklus registreret",
  cycle_timer_reset: "Cyklustimer nulstillet",
  adrenaline_given: "Adrenalin givet",
  adrenaline_timer_reset: "Adrenalin-timer nulstillet",
  amiodarone_given: "Amiodaron givet",
  airway_event: "Luftvejshændelse",
  rosc: "ROSC registreret",
  re_arrest: "Re-arrest registreret",
  mors: "MORS registreret",
  transport_decision: "Transportbeslutning registreret",
  physician_instruction: "Lægelig ordre registreret",
  free_note: "Note registreret",
  event_correction: "Registrering rettet",
  session_ended: "Session afsluttet",
};

export type EventButtonCategory = "shock" | "medication" | "airway" | "outcome-success" | "outcome-danger" | "other";

export const VISIBLE_EVENT_BUTTONS: {
  type: ArrestEventType;
  label: string;
  category: EventButtonCategory;
}[] = [
  { type: "shock_delivered", label: "Stød", category: "shock" },
  { type: "adrenaline_given", label: "Adrenalin", category: "medication" },
  { type: "amiodarone_given", label: "Amiodaron", category: "medication" },
  { type: "rosc", label: "ROSC", category: "outcome-success" },
  { type: "mors", label: "MORS", category: "outcome-danger" },
  { type: "free_note", label: "Note", category: "other" },
];

export function formatArrestEventLabel(
  event: { type: ArrestEventType; note?: string; metadata?: ArrestEvent["metadata"] },
): string {
  if (event.type === "rhythm_check" && event.note?.startsWith("Stød ikke afgivet")) return event.metadata?.nonShockRhythm ? `Intet stød · ${event.metadata.nonShockRhythm}` : "Intet stød";
  const label = event.type === "shock_delivered" ? "Stød afgivet" : EVENT_LABELS_DA[event.type];
  return event.type === "shock_delivered" && event.metadata?.shockRhythm
    ? `${label} · ${event.metadata.shockRhythm}`
    : label;
}

/** User-facing event log deliberately uses local clock time only, never date/seconds. */
export function formatArrestClock(occurredAt: string): string {
  const date = new Date(occurredAt);
  if (Number.isNaN(date.getTime())) return "--:--";
  const parts = new Intl.DateTimeFormat("da-DK", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return hour.padStart(2, "0") + ":" + minute.padStart(2, "0");
}

/** Whole minutes since the session was started. Seconds remain in storage. */
export function formatArrestMinuteOffset(elapsedSeconds: number): string {
  const minutes = Number.isFinite(elapsedSeconds) ? Math.floor(Math.max(0, elapsedSeconds) / 60) : 0;
  return "+" + minutes + " min";
}

export function formatElapsed(totalSeconds: number): string {
  const seconds = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return hours > 0
    ? [hours, minutes, remainder].map((value) => String(value).padStart(2, "0")).join(":")
    : [minutes, remainder].map((value) => String(value).padStart(2, "0")).join(":");
}

export type CardiacLandingActionState = {
  primaryLabel: "Start" | "Fortsæt";
  showPrimary: boolean;
  showClear: boolean;
};

export function getCardiacLandingActionState(
  activeSession: ArrestSession | null,
  corrupted: boolean,
): CardiacLandingActionState {
  return {
    primaryLabel: activeSession ? "Fortsæt" : "Start",
    showPrimary: !corrupted,
    showClear: Boolean(activeSession) || corrupted,
  };
}

export type CardiacLandingSummary = {
  sessionStartedAt: string;
  shockCount: number;
  adrenalineCount: number;
  elapsedSeconds: number;
  outcome: "rosc" | "mors" | null;
  outcomeOccurredAt: string | null;
};

function latestOutcomeEvent(events: ArrestEvent[]): ArrestEvent | null {
  return events.reduce<ArrestEvent | null>((latest, event) => {
    if (event.type !== "rosc" && event.type !== "mors" && event.type !== "re_arrest") return latest;
    if (!latest) return event;
    return new Date(event.occurredAt).getTime() >= new Date(latest.occurredAt).getTime()
      ? event
      : latest;
  }, null);
}

export function getCardiacLandingSummary(
  session: ArrestSession,
  now: Date | string | number,
): CardiacLandingSummary {
  const summary = summarizeArrestSession(session);
  const outcomeEvent = latestOutcomeEvent(getEffectiveArrestEvents(session));

  return {
    sessionStartedAt: session.startedAt,
    shockCount: summary.shockCount,
    adrenalineCount: summary.adrenalineCount,
    elapsedSeconds: getElapsedSeconds(session.startedAt, now),
    outcome: summary.latestOutcome,
    outcomeOccurredAt: summary.latestOutcome ? outcomeEvent?.occurredAt ?? null : null,
  };
}

export function getArrestHandover(session: ArrestSession) {
  const effective = [...getEffectiveArrestEvents(session)].sort((a,b)=>Date.parse(a.occurredAt)-Date.parse(b.occurredAt));
  const byType = (type: ArrestEventType) => effective.filter(e=>e.type===type);
  const last = (events: ArrestEvent[]) => events.at(-1) ?? null;
  const shocks=byType("shock_delivered"), adrenaline=byType("adrenaline_given"), amiodarone=byType("amiodarone_given");
  const noShock=byType("rhythm_check").filter(e=>e.note?.startsWith("Stød ikke afgivet"));
  const outcome=last(effective.filter(e=>e.type==="rosc"||e.type==="mors"||e.type==="re_arrest"));
  const relevant=effective.filter(e=>["shock_delivered","adrenaline_given","amiodarone_given","rhythm_check","airway_event","rosc","re_arrest","mors","transport_decision","physician_instruction","free_note"].includes(e.type));
  return {shocks,adrenaline,amiodarone,noShock,outcome,firstShock:shocks[0]??null,lastShock:last(shocks),lastAdrenaline:last(adrenaline),lastAmiodarone:last(amiodarone),relevant};
}
