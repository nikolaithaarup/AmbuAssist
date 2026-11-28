import { addArrestEvent, findLatestAdrenalineTimerAnchorEvent, getLatestCycleTimerResetEvent, type ArrestSession, type ArrestEventType } from "./session";

export const WATCH_ACTIONS = ["adrenaline", "amiodarone", "shock_vf", "shock_pvt", "no_shock"] as const;
export type WatchAction = typeof WATCH_ACTIONS[number];
export type WatchCommand = { id: string; action: WatchAction; occurredAt: number };
export type WatchSnapshot = { startedAt: number; cycleAnchor: number; cycleDuration: number; adrenalineAnchor: number | null };

export function watchSnapshot(session: ArrestSession): WatchSnapshot {
  const cycle = getLatestCycleTimerResetEvent(session);
  const adrenaline = findLatestAdrenalineTimerAnchorEvent(session);
  return {
    startedAt: Date.parse(session.startedAt),
    cycleAnchor: cycle ? Date.parse(cycle.occurredAt) - (cycle.metadata?.timerElapsedSeconds ?? 0) * 1000 : Date.parse(session.startedAt),
    cycleDuration: session.cycleDurationSeconds,
    adrenalineAnchor: adrenaline ? Date.parse(adrenaline.occurredAt) - (adrenaline.metadata?.timerElapsedSeconds ?? 0) * 1000 : null,
  };
}

export function applyWatchCommand(session: ArrestSession, command: WatchCommand, now: number): ArrestSession {
  if (session.status !== "active" || !/^[0-9a-f-]{36}$/i.test(command.id) ||
      !WATCH_ACTIONS.includes(command.action) || !Number.isFinite(command.occurredAt) ||
      command.occurredAt < Date.parse(session.startedAt) || command.occurredAt > now + 5000) return session;
  const id = "watch-" + command.id;
  if (session.events.some(event => event.id === id)) return session;
  const action = command.action;
  const type: ArrestEventType = action === "adrenaline" ? "adrenaline_given" : action === "amiodarone" ? "amiodarone_given" :
    action === "no_shock" ? "rhythm_check" : "shock_delivered";
  const metadata = action === "shock_vf" ? { shockRhythm: "VF" as const } : action === "shock_pvt" ? { shockRhythm: "pVT" as const } : undefined;
  // Create against an empty event list to avoid the local rapid-tap guard rejecting
  // delayed, explicitly confirmed remote events. The command UUID is the dedupe key.
  const generated = addArrestEvent({ ...session, events: [] }, type, command.occurredAt,
    action === "no_shock" ? "Stød ikke afgivet · Apple Watch" : undefined, "manual", metadata).events[0];
  if (!generated) return session;
  return { ...session, events: [...session.events, { ...generated, id }].sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)) };
}
