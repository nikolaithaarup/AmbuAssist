import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ArrestEvent, ArrestEventType, ArrestSession } from "../domain/cardiac-resus/session";

const ACTIVE_SESSION_KEY = "ambuassist.cardiac-resus.active.v1";
const LATEST_SESSION_KEY = "ambuassist.cardiac-resus.latest.v1";

const KNOWN_EVENT_TYPES = new Set<ArrestEventType>([
  "session_started", "rhythm_check", "shock_delivered", "cpr_cycle_marker",
  "cycle_timer_reset", "adrenaline_given", "adrenaline_timer_reset",
  "amiodarone_given", "airway_event", "rosc", "re_arrest", "mors",
  "transport_decision", "physician_instruction", "free_note", "session_ended",
  "event_correction",
]);

function isValidTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(new Date(value).getTime());
}

function parseEvent(value: unknown): ArrestEvent | null {
  if (!value || typeof value !== "object") return null;
  const event = value as Record<string, unknown>;
  if (
    typeof event.id !== "string" ||
    !isValidTimestamp(event.occurredAt) ||
    !Number.isFinite(event.elapsedSeconds) || Number(event.elapsedSeconds) < 0 ||
    !Number.isFinite(event.cycleNumber) || Number(event.cycleNumber) < 1 ||
    (event.source !== "manual" && event.source !== "system") ||
    typeof event.type !== "string"
  ) return null;

  const knownType = KNOWN_EVENT_TYPES.has(event.type as ArrestEventType);
  const originalNote = typeof event.note === "string" ? event.note : undefined;
  const shockRhythm = event.metadata && typeof event.metadata === "object"
    ? (event.metadata as { shockRhythm?: unknown }).shockRhythm
    : undefined;
  const nonShockRhythm = event.type === "rhythm_check" && event.metadata && typeof event.metadata === "object"
    ? (event.metadata as { nonShockRhythm?: unknown }).nonShockRhythm
    : undefined;
  const cycleNumberAtReset = event.metadata && typeof event.metadata === "object"
    ? (event.metadata as { cycleNumberAtReset?: unknown }).cycleNumberAtReset
    : undefined;

  return {
    id: event.id,
    type: knownType ? event.type as ArrestEventType : "free_note",
    occurredAt: event.occurredAt,
    elapsedSeconds: Math.floor(Number(event.elapsedSeconds)),
    cycleNumber: Math.floor(Number(event.cycleNumber)),
    source: event.source,
    ...(knownType
      ? (originalNote ? { note: originalNote } : {})
      : { note: `Ukendt tidligere hændelse: ${event.type}${originalNote ? ` · ${originalNote}` : ""}` }),
    ...(
      shockRhythm === "VF" || shockRhythm === "pVT" || nonShockRhythm === "ASYS" || nonShockRhythm === "PEA" ||
      (Number.isFinite(cycleNumberAtReset) && Number(cycleNumberAtReset) > 0)
        ? {
            metadata: {
              ...(shockRhythm === "VF" || shockRhythm === "pVT" ? { shockRhythm } : {}),
              ...(nonShockRhythm === "ASYS" || nonShockRhythm === "PEA" ? { nonShockRhythm } : {}),
              ...(Number.isFinite(cycleNumberAtReset) && Number(cycleNumberAtReset) > 0
                ? { cycleNumberAtReset: Math.floor(Number(cycleNumberAtReset)) }
                : {}),
            },
          }
        : {}
    ),
    ...(typeof event.correctedEventId === "string" ? { correctedEventId: event.correctedEventId } : {}),
  };
}

export function parseStoredArrestSession(raw: string | null): ArrestSession | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (
      !value || typeof value !== "object" ||
      value.schemaVersion !== 1 ||
      typeof value.id !== "string" ||
      !isValidTimestamp(value.startedAt) ||
      (value.status !== "active" && value.status !== "ended") ||
      !Number.isFinite(value.cycleDurationSeconds) || Number(value.cycleDurationSeconds) <= 0 ||
      !Array.isArray(value.events) ||
      (value.endedAt !== undefined && !isValidTimestamp(value.endedAt))
    ) return null;
    const events = value.events.map(parseEvent);
    if (events.some((event) => event === null)) return null;
    return {
      id: value.id,
      startedAt: value.startedAt,
      status: value.status,
      cycleDurationSeconds: Number(value.cycleDurationSeconds),
      events: events as ArrestEvent[],
      schemaVersion: 1,
      ...(typeof value.endedAt === "string" ? { endedAt: value.endedAt } : {}),
    };
  } catch {
    return null;
  }
}

// Clinical session state is deliberately process-memory only. Do not introduce
// AsyncStorage, localStorage, sessionStorage, IndexedDB, filesystem or network writes here.
const LEGACY_KEYS = [ACTIVE_SESSION_KEY, LATEST_SESSION_KEY,
  "ambuassist.watch.last-simulation.v1", "ambuassist.watch.demo.v2", "ambuassist.watch.demo.v2.previous"];
export const SUMMARY_RETENTION_MS = 15 * 60 * 1000;
let active: ArrestSession | null = null;
type TemporarySummary = { session: ArrestSession; expiresAt: number };
let latest: TemporarySummary | null = null;
let watch: TemporarySummary | null = null;
let owner: string | null = null;
let generation = 0;
let cleanupSucceeded = false;
let cleanupInFlight: Promise<boolean> | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | null = null;

function expireSummaries() {
  const now = Date.now();
  if (latest && latest.expiresAt <= now) latest = null;
  if (watch && watch.expiresAt <= now) watch = null;
}
function scheduleExpiry() {
  if (expiryTimer !== null) clearTimeout(expiryTimer);
  expiryTimer = null;
  expireSummaries();
  const next = Math.min(latest?.expiresAt ?? Infinity, watch?.expiresAt ?? Infinity);
  if (Number.isFinite(next)) {
    expiryTimer = setTimeout(scheduleExpiry, Math.max(0, next - Date.now()));
    // Node tests should not be kept alive by this privacy timer.
    (expiryTimer as unknown as { unref?: () => void }).unref?.();
  }
}

/** Remove obsolete persisted keys without reading, migrating or logging the contents. */
export function isLegacyClinicalStorageKey(key: string | null): boolean { return key !== null && LEGACY_KEYS.includes(key); }
export function purgeLegacyClinicalStorage(force = false): Promise<boolean> {
  if (force) cleanupSucceeded = false;
  if (cleanupSucceeded) return Promise.resolve(true);
  if (cleanupInFlight) return force ? cleanupInFlight.then(() => purgeLegacyClinicalStorage(true)) : cleanupInFlight;
  cleanupInFlight = Promise.allSettled(LEGACY_KEYS.map(async key => AsyncStorage.removeItem(key)))
    .then(results => {
      cleanupSucceeded = results.every(result => result.status === "fulfilled");
      return cleanupSucceeded;
    })
    .finally(() => { cleanupInFlight = null; });
  return cleanupInFlight;
}

export function clearClinicalSessionMemory(): void {
  generation += 1;
  active = latest = watch = null;
  if (expiryTimer !== null) clearTimeout(expiryTimer);
  expiryTimer = null;
}

/** Called synchronously before rendering a different identity or unauthenticated screen. */
export function setClinicalSessionOwner(next: string | null): void {
  if (next === owner) return;
  clearClinicalSessionMemory();
  owner = next;
}

export function clinicalSessionGeneration(): number { return generation; }
function assertCurrent(expected: number): void {
  if (!owner || expected !== generation) throw new Error("Clinical session context has changed");
}
export type ActiveSessionInspection = { session: ArrestSession | null; corrupted: boolean };
export async function inspectActiveArrestSession(): Promise<ActiveSessionInspection> {
  const generationAtStart = generation;
  const cleaned = await purgeLegacyClinicalStorage();
  if (generationAtStart !== generation || !owner) return { session: null, corrupted: !cleaned };
  return { session: active, corrupted: !cleaned };
}
export async function getActiveArrestSession(): Promise<ArrestSession | null> {
  return (await inspectActiveArrestSession()).session;
}

export async function saveActiveArrestSession(session: ArrestSession, expected = generation): Promise<void> {
  assertCurrent(expected);
  if (session.status !== "active" || isWatchTestSession(session)) throw new Error("Only active clinical sessions can be retained");
  if (!(await purgeLegacyClinicalStorage())) throw new Error("Legacy device cleanup failed");
  assertCurrent(expected);
  if (active && active.id !== session.id) throw new Error("Another session is active");
  // A new patient/session can never expose a previous summary.
  if (!active) {
    latest = watch = null;
    scheduleExpiry();
  }
  active = session;
}

export type SerializedArrestSessionWriter = {
  save: (session: ArrestSession) => Promise<void>;
  flush: () => Promise<void>;
};
export function createSerializedArrestSessionWriter(
  persist?: (session: ArrestSession) => Promise<void>,
): SerializedArrestSessionWriter {
  const expected = generation;
  const writeSession = persist ?? ((session: ArrestSession) => saveActiveArrestSession(session, expected));
  let pending: Promise<void> = Promise.resolve();
  return {
    save(session) {
      const write = pending.catch(() => undefined).then(() => {
        if (!persist) assertCurrent(expected);
        return writeSession(session);
      });
      pending = write;
      return write;
    },
    flush() { return pending; },
  };
}

export async function clearActiveArrestSession(): Promise<void> {
  clearClinicalSessionMemory();
  // Retry migration if unavailable at startup. Never claim successful cleanup on failure.
  if (!(await purgeLegacyClinicalStorage())) throw new Error("Legacy device cleanup failed");
}
export async function clearLatestArrestSession(fromWatch = false): Promise<void> {
  if (fromWatch) watch = null;
  else latest = null;
  scheduleExpiry();
}
export type EndedSessionSaveResult = { activeDraftRemoved: boolean };
export async function saveEndedArrestSession(session: ArrestSession, expected = generation): Promise<EndedSessionSaveResult> {
  assertCurrent(expected);
  if (session.status !== "ended" || isWatchTestSession(session) || active?.id !== session.id) throw new Error("Only the current session can be ended");
  active = null;
  latest = { session, expiresAt: Date.now() + SUMMARY_RETENTION_MS };
  scheduleExpiry();
  return { activeDraftRemoved: true };
}
export async function getLatestArrestSession(): Promise<ArrestSession | null> {
  expireSummaries();
  return owner ? latest?.session ?? null : null;
}

export function isWatchTestSession(session: ArrestSession): boolean {
  return /^watch-demo-[a-f0-9]{12}$/.test(session.id);
}
export async function getLatestWatchSession(): Promise<ArrestSession | null> {
  expireSummaries();
  return owner ? watch?.session ?? null : null;
}
export async function saveLatestWatchSession(session: ArrestSession, expected = generation): Promise<void> {
  assertCurrent(expected);
  if (!isWatchTestSession(session) || session.status !== "ended") throw new Error("Only completed watch test sessions can be imported");
  const valid = parseStoredArrestSession(JSON.stringify(session));
  if (!valid) throw new Error("Invalid watch session");
  if (!(await purgeLegacyClinicalStorage())) throw new Error("Legacy device cleanup failed");
  assertCurrent(expected);
  watch = { session: valid, expiresAt: Date.now() + SUMMARY_RETENTION_MS };
  scheduleExpiry();
}
