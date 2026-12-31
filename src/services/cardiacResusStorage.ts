import {
  createArrestSession,
  endArrestSession,
  endArrestSessionWithOutcome,
  resumeArrestSession,
  type ArrestSession,
} from "../domain/cardiac-resus/session";
import { createSessionClock, monotonicNow } from "../domain/cardiac-resus/clock";
import { compileWatchQr, type WatchQrPage } from "../domain/cardiac-resus/watchQr";
import { acquireArrestLease, type ReleaseLease } from "./arrestLease";

// Deliberately never read, migrate, remove or write device-global legacy keys.
// No clinical data leaves the owning document/runtime. See ARREST_REVIEW.md.
export const SUMMARY_RETENTION_MS = 15 * 60 * 1000;
export type SessionRecord = Readonly<{
  generation: number;
  revision: number;
  session: ArrestSession;
}>;
type Handover = SessionRecord & { readonly wallDeadline: number; readonly tickDeadline: number };
type State = Readonly<{
  generation: number;
  active: SessionRecord | null;
  latest: Handover | null;
  watch: Handover | null;
}>;

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error("Session changed or unavailable");
}

function seal(session: ArrestSession): ArrestSession {
  for (const event of session.events) {
    check(
      event.note === undefined ||
        (event.type === "rhythm_check" && event.note === "Stød ikke afgivet") ||
        (event.type === "event_correction" &&
          (event.note === "Seneste registrering markeret som rettet" || event.note === "Tid justeret")),
    );
    if (event.metadata) Object.freeze(event.metadata);
    Object.freeze(event);
  }
  Object.freeze(session.events);
  return Object.freeze(session);
}

function remaining(record: Handover | null) {
  if (!record) return Infinity;
  const wall = record.wallDeadline - Date.now();
  const ticks = record.tickDeadline - monotonicNow();
  // A backwards wall adjustment must never extend the handover window.
  if (!Number.isFinite(wall) || wall > SUMMARY_RETENTION_MS) return 0;
  return Number.isFinite(ticks) ? Math.min(wall, ticks) : wall;
}

export function createArrestStore(acquire = acquireArrestLease) {
  let owner: string | null = null;
  let state: State = Object.freeze({ generation: 0, active: null, latest: null, watch: null });
  let revision = 0;
  let release: ReleaseLease | undefined;
  let pending: symbol | undefined;
  let clock: ReturnType<typeof createSessionClock> | undefined;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  function scheduleExpiry() {
    if (expiry !== undefined) clearTimeout(expiry);
    const delay = Math.min(remaining(state.latest), remaining(state.watch));
    if (Number.isFinite(delay)) {
      expiry = setTimeout(
        () => {
          expire();
          scheduleExpiry();
        },
        Math.max(1, Math.ceil(delay)),
      );
      (expiry as unknown as { unref?: () => void }).unref?.();
    }
  }
  function publish(next: State) {
    state = Object.freeze(next);
    scheduleExpiry();
    for (const notify of listeners) notify();
  }
  function expire() {
    const latest = remaining(state.latest) > 0 ? state.latest : null;
    const watch = remaining(state.watch) > 0 ? state.watch : null;
    if (!latest && !state.active) clock = undefined;
    if (latest !== state.latest || watch !== state.watch) publish({ ...state, latest, watch });
  }
  function record(session: ArrestSession): SessionRecord {
    return Object.freeze({ session: seal(session), generation: state.generation, revision: ++revision });
  }
  function handover(session: ArrestSession): Handover {
    return Object.freeze({
      ...record(session),
      wallDeadline: Date.now() + SUMMARY_RETENTION_MS,
      tickDeadline: monotonicNow() + SUMMARY_RETENTION_MS,
    });
  }
  function relinquish() {
    const done = release;
    release = undefined;
    done?.();
  }
  function clearMemory() {
    pending = undefined;
    relinquish();
    clock = undefined;
    publish({ generation: state.generation + 1, active: null, latest: null, watch: null });
  }
  function assertActive(expected: SessionRecord) {
    check(
      owner &&
        release &&
        state.active &&
        state.active === expected &&
        expected.generation === state.generation &&
        expected.session.id === state.active.session.id &&
        expected.revision === state.active.revision,
    );
  }
  async function activate(expected: State, resume: boolean, stillFocused: () => boolean) {
    expire();
    check(owner && !pending && !state.active && expected === state && (!resume || state.latest));
    const ticket = Symbol();
    pending = ticket;
    const nextClock = resume ? clock : createSessionClock();
    const start = nextClock?.().now;
    let acquired: ReleaseLease | undefined;
    try {
      acquired = await acquire();
      expire();
      check(
        owner &&
          expected === state &&
          pending === ticket &&
          !state.active &&
          stillFocused() &&
          nextClock &&
          start !== undefined,
      );
      const active = record(
        resume && state.latest ? resumeArrestSession(state.latest.session) : createArrestSession(start),
      );
      release = acquired;
      acquired = undefined;
      clock = nextClock;
      publish({ ...state, active, latest: null, watch: null });
      return active;
    } finally {
      acquired?.();
      if (pending === ticket) pending = undefined;
    }
  }

  return {
    subscribe(callback: () => void) {
      listeners.add(callback);
      return () => {
        listeners.delete(callback);
      };
    },
    snapshot: () => state,
    expire,
    clearMemory,
    setOwner(next: string | null) {
      if (next === owner) return;
      owner = next;
      clearMemory();
    },
    time: () => clock?.() ?? { now: Date.now(), uncertain: false },
    canReload: () => !pending && !state.active && !state.latest && !state.watch,
    start: (expected: State, stillFocused: () => boolean) => activate(expected, false, stillFocused),
    resume: (expected: State, stillFocused: () => boolean) => activate(expected, true, stillFocused),
    update(expected: SessionRecord, transform: (session: ArrestSession, now: number) => ArrestSession) {
      assertActive(expected);
      const previous = expected.session;
      const next = transform(previous, clock!().now);
      if (next === previous) return false;
      assertActive(expected);
      // A stale or replacement log must never overwrite any committed event.
      check(
        next.id === previous.id &&
          next.startedAt === previous.startedAt &&
          next.status === "active" &&
          next.cycleDurationSeconds === previous.cycleDurationSeconds &&
          next.events.length > previous.events.length &&
          previous.events.every((event, index) => event === next.events[index]),
      );
      const active = record(next);
      publish({ ...state, active });
      return true;
    },
    finish(expected: SessionRecord, outcome?: "rosc" | "mors") {
      assertActive(expected);
      const now = clock!().now;
      // Construct and validate the complete replacement before a single synchronous
      // transition. No half-written summary + active pair and no later async clear.
      const latest = handover(
        outcome
          ? endArrestSessionWithOutcome(expected.session, outcome, now)
          : endArrestSession(expected.session, now),
      );
      relinquish();
      publish({ ...state, active: null, latest });
    },
    clearActive(expected: SessionRecord) {
      assertActive(expected);
      relinquish();
      clock = undefined;
      publish({ ...state, active: null });
    },
    clearSummary(expected: SessionRecord) {
      expire();
      check(owner && expected && (expected === state.latest || expected === state.watch));
      if (expected === state.latest) {
        clock = undefined;
        publish({ ...state, latest: null });
      } else {
        publish({ ...state, watch: null });
      }
    },
    importExercise(pages: WatchQrPage[], generation: number) {
      check(owner && generation === state.generation);
      const session = compileWatchQr(pages);
      check(/^watch-demo-[a-f0-9]{12}$/.test(session.id) && session.status === "ended");
      publish({ ...state, watch: handover(session) });
    },
  };
}

export const arrestStore = createArrestStore();
export const setClinicalSessionOwner = arrestStore.setOwner;
export const clearClinicalSessionMemory = arrestStore.clearMemory;
