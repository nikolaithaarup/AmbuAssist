import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  addAdrenalineTimerResetEvent,
  addArrestEvent,
  addCycleTimerResetEvent,
  addNoShockEvent,
  addShockEvent,
  adjustManualArrestEventMinute,
  correctLatestManualArrestEvent,
  getCycleDisplayState,
  getSecondsSinceAdrenalineTimerAnchor,
  summarizeArrestSession,
} from "../domain/cardiac-resus/session";
import { createSessionClock } from "../domain/cardiac-resus/clock";
import { parseWatchQr } from "../domain/cardiac-resus/watchQr";
import { acquireWebLease, type ReleaseLease } from "./arrestLease";
import { createArrestStore, SUMMARY_RETENTION_MS } from "./cardiacResusStorage";

const visible = () => true;
const startAt = Date.parse("2026-01-01T10:00:00Z");
const watch = [
  parseWatchQr(
    ["AAW4", "123456789abc", (startAt / 1000).toString(36), "a", "4", "1", "1", "0a,2R,3X,4E"].join(":"),
  ),
];

function setup(acquire: () => Promise<ReleaseLease> = async () => () => {}) {
  const store = createArrestStore(acquire);
  store.setOwner("fixture-a");
  return store;
}
beforeEach(() => {
  jest.useFakeTimers({ now: startAt });
});
afterEach(() => {
  jest.useRealTimers();
});

test("resuming handover B cannot overwrite active A, stale finish/clear A cannot remove C", async () => {
  const store = setup();
  const b = await store.start(store.snapshot(), visible);
  store.finish(b);
  const old = store.snapshot();
  const a = await store.start(old, visible);
  await expect(store.resume(old, visible)).rejects.toThrow();
  expect(store.snapshot().active).toBe(a);
  expect(store.snapshot().latest).toBeNull();
  store.finish(a);
  const c = await store.start(store.snapshot(), visible);
  expect(() => store.finish(a, "rosc")).toThrow();
  expect(() => store.clearActive(a)).toThrow();
  expect(() => store.clearSummary(old.latest!)).toThrow();
  expect(store.snapshot().active).toBe(c);
  expect(store.snapshot().latest).toBeNull();
});

test("same session, earlier revision and duplicate completion cannot erase a drug or finish twice", async () => {
  const store = setup();
  const before = await store.start(store.snapshot(), visible);
  expect(store.update(before, (s, at) => addArrestEvent(s, "adrenaline_given", at))).toBe(true);
  const after = store.snapshot().active!;
  expect(after.revision).toBeGreaterThan(before.revision);
  expect(() => store.clearActive(before)).toThrow();
  expect(() => store.finish(before)).toThrow();
  expect(() => store.update(before, (s, at) => addShockEvent(s, "VF", at))).toThrow();
  expect(store.update(after, (s, at) => addArrestEvent(s, "adrenaline_given", at))).toBe(false);
  store.finish(after, "rosc");
  const completed = store.snapshot();
  expect(() => store.finish(after, "mors")).toThrow();
  expect(store.snapshot()).toBe(completed);
  expect(completed.latest!.session.events.map((e) => e.type)).toEqual([
    "session_started",
    "adrenaline_given",
    "rosc",
    "session_ended",
  ]);
  const resumed = await store.resume(completed, visible);
  expect(resumed.session.id).toBe(after.session.id);
  expect(() => store.finish(after)).toThrow();
  expect(store.snapshot().active).toBe(resumed);
  expect(store.snapshot().latest).toBeNull();
});

test("failed transforms and unsolicited replacements never change the committed log", async () => {
  const store = setup();
  const a = await store.start(store.snapshot(), visible);
  const before = store.snapshot();
  expect(() =>
    store.update(a, () => {
      throw new Error("interrupted");
    }),
  ).toThrow("interrupted");
  expect(() => store.update(a, (s) => ({ ...s, events: [] }))).toThrow();
  expect(() =>
    store.update(a, (s, at) => addShockEvent({ ...s, id: "watch-demo-123456789abc" }, "VF", at)),
  ).toThrow();
  expect(() => store.update(a, (s, at) => addArrestEvent(s, "rhythm_check", at, "test" as never))).toThrow();
  expect(() =>
    store.update(a, (s) => {
      s.events.push(s.events[0]);
      return s;
    }),
  ).toThrow();
  expect(store.snapshot()).toBe(before);
  expect(store.update(a, (s, at) => addShockEvent(s, "pVT", at))).toBe(true);
  expect(store.snapshot().active!.session.events).toHaveLength(2);
});

test("failed exclusivity check leaves no draft and a failed resume preserves the handover", async () => {
  const release = jest.fn();
  const acquire = jest
    .fn()
    .mockRejectedValueOnce(new Error("denied"))
    .mockResolvedValueOnce(release)
    .mockRejectedValueOnce(new Error("busy"))
    .mockResolvedValueOnce(release);
  const store = setup(acquire);
  await expect(store.start(store.snapshot(), visible)).rejects.toThrow("denied");
  expect(store.canReload()).toBe(true);
  const a = await store.start(store.snapshot(), visible);
  expect(store.canReload()).toBe(false);
  store.finish(a);
  expect(release).toHaveBeenCalledTimes(1);
  const summary = store.snapshot();
  expect(store.canReload()).toBe(false);
  await expect(store.resume(summary, visible)).rejects.toThrow("busy");
  expect(store.snapshot()).toBe(summary);
  const resumed = await store.resume(summary, visible);
  store.clearActive(resumed);
  expect(store.canReload()).toBe(true);
  expect(release).toHaveBeenCalledTimes(2);
});

test("owner change while waiting for Web Lock rejects old callback, duplicate tap, and late exercise import", async () => {
  let allow!: (done: ReleaseLease) => void;
  const release = jest.fn();
  const store = setup(
    () =>
      new Promise((resolve) => {
        allow = resolve;
      }),
  );
  const old = store.snapshot();
  const first = store.start(old, visible);
  await expect(store.start(old, visible)).rejects.toThrow();
  expect(store.canReload()).toBe(false);
  store.setOwner(null);
  store.setOwner("fixture-b");
  allow(release);
  await expect(first).rejects.toThrow();
  expect(release).toHaveBeenCalledTimes(1);
  expect(() => store.importExercise(watch, old.generation)).toThrow();
  expect(store.canReload()).toBe(true);
  expect(store.snapshot()).toMatchObject({ active: null, latest: null, watch: null });
});

test("losing focus before the lock arrives cancels creation without exposing a half-started session", async () => {
  const release = jest.fn();
  const store = setup(async () => release);
  await expect(store.start(store.snapshot(), () => false)).rejects.toThrow();
  expect(release).toHaveBeenCalledTimes(1);
  expect(store.snapshot().active).toBeNull();
  expect(store.canReload()).toBe(true);
});

test("two same-origin tabs have a single owner and no payload transfer", async () => {
  let taken = false;
  const locks = {
    request: jest.fn(async (_name, options, callback) => {
      expect(options).toEqual({ mode: "exclusive", ifAvailable: true });
      if (taken) return callback(null);
      taken = true;
      try {
        await callback({});
      } finally {
        taken = false;
      }
    }),
  };
  const tabA = setup(() => acquireWebLease(locks));
  const tabB = setup(() => acquireWebLease(locks));
  const b = await tabB.start(tabB.snapshot(), visible);
  tabB.finish(b);
  await Promise.resolve();
  const active = await tabA.start(tabA.snapshot(), visible);
  await expect(tabB.resume(tabB.snapshot(), visible)).rejects.toThrow();
  await expect(tabB.start(tabB.snapshot(), visible)).rejects.toThrow();
  expect(tabA.snapshot().active).toBe(active);
  expect(tabB.snapshot().active).toBeNull();
  expect(tabB.snapshot().latest!.session.id).toBe(b.session.id);
  tabA.setOwner(null);
  await Promise.resolve();
  expect((await tabB.resume(tabB.snapshot(), visible)).session.id).toBe(b.session.id);
  tabB.clearMemory();
  await expect(acquireWebLease()).rejects.toThrow();
});

test("same owner can return. Sign-out, account change and cold reload never expose a prior owner's records", async () => {
  const store = setup();
  const a = await store.start(store.snapshot(), visible);
  store.setOwner("fixture-a");
  expect(store.snapshot().active).toBe(a);
  store.finish(a);
  store.importExercise(watch, store.snapshot().generation);
  const previous = store.snapshot();
  expect(setup().snapshot()).toMatchObject({ active: null, latest: null, watch: null });
  store.setOwner("fixture-b");
  expect(store.snapshot()).toMatchObject({ active: null, latest: null, watch: null });
  await expect(store.resume(previous, visible)).rejects.toThrow();
  store.setOwner(null);
  await expect(store.start(store.snapshot(), visible)).rejects.toThrow();
  store.setOwner("fixture-a");
  expect(store.canReload()).toBe(true);
});

test("watch QR never becomes clinical and cannot alter an existing active log or handover", async () => {
  const store = setup();
  const a = await store.start(store.snapshot(), visible);
  store.importExercise(watch, a.generation);
  expect(store.snapshot().active).toBe(a);
  expect(store.snapshot().watch?.session.id).toBe("watch-demo-123456789abc");
  expect(store.snapshot().watch?.session.events.at(-2)?.metadata?.nonShockRhythm).toBe("PEA");
  expect(() => store.finish(store.snapshot().watch!)).toThrow();
  expect(() => store.clearActive(store.snapshot().watch!)).toThrow();
  store.finish(a);
  const clinical = store.snapshot().latest;
  store.importExercise(watch, a.generation);
  store.clearSummary(store.snapshot().watch!);
  expect(store.snapshot().latest).toBe(clinical);
  store.clearSummary(clinical!);
  store.importExercise(watch, a.generation);
  await expect(store.resume(store.snapshot(), visible)).rejects.toThrow();
});

test("temporary handovers expire visibly and cannot be revived after clock rollback or a suspended page", async () => {
  const store = setup();
  const a = await store.start(store.snapshot(), visible);
  store.finish(a);
  store.importExercise(watch, a.generation);
  const old = store.snapshot();
  const onChange = jest.fn();
  const stop = store.subscribe(onChange);
  jest.advanceTimersByTime(SUMMARY_RETENTION_MS - 1);
  expect(store.snapshot()).toBe(old);
  jest.advanceTimersByTime(1);
  expect(onChange).toHaveBeenCalled();
  expect(store.canReload()).toBe(true);
  await expect(store.resume(old, visible)).rejects.toThrow();
  stop();
  store.importExercise(watch, a.generation);
  jest.setSystemTime(startAt);
  store.expire();
  expect(store.canReload()).toBe(true);
  const b = await store.start(store.snapshot(), visible);
  store.finish(b);
  jest.setSystemTime(startAt + SUMMARY_RETENTION_MS + 1);
  await expect(store.resume(store.snapshot(), visible)).rejects.toThrow();
  expect(store.canReload()).toBe(true);
});

test("onset, markers, both manual offsets and corrections survive a return and rapid resume", async () => {
  const store = setup();
  await store.start(store.snapshot(), visible);
  const active = () => store.snapshot().active!;
  jest.advanceTimersByTime(60_000);
  store.update(active(), (s, at) => addArrestEvent(s, "adrenaline_given", at));
  jest.advanceTimersByTime(20_000);
  store.update(active(), (s, at) => addShockEvent(s, "VF", at));
  store.update(active(), (s, at) => addNoShockEvent(s, at, "PEA"));
  store.update(active(), (s, at) => correctLatestManualArrestEvent(s, at));
  const shock = active().session.events[2];
  store.update(active(), (s, at) => adjustManualArrestEventMinute(s, shock.id, 1, at));
  store.update(active(), (s, at) => addCycleTimerResetEvent(s, at, 1));
  store.update(active(), (s, at) => addAdrenalineTimerResetEvent(s, at, 3));
  const before = active().session;
  store.finish(active());
  jest.advanceTimersByTime(17_000);
  const resumed = (await store.resume(store.snapshot(), visible)).session;
  expect(resumed.startedAt).toBe(new Date(startAt).toISOString());
  expect(resumed.events.slice(0, -1)).toEqual(before.events);
  expect(resumed.events[2].occurredAt).toBe(new Date(startAt + 80_000).toISOString());
  expect(resumed.events.filter((e) => e.type === "event_correction")).toHaveLength(2);
  expect(getCycleDisplayState(resumed, store.time().now).elapsedInCycleSeconds).toBe(77);
  expect(getSecondsSinceAdrenalineTimerAnchor(resumed, store.time().now)).toBe(197);
  expect(summarizeArrestSession(resumed)).toMatchObject({
    shockCount: 1,
    shockVfCount: 1,
    adrenalineCount: 1,
  });
});

test("suspension reconciles elapsed time while clock changes latch uncertainty without replaying elapsed cues", () => {
  const clock = createSessionClock(startAt, 0);
  expect(clock(startAt + 289_000, 289_000)).toEqual({ now: startAt + 289_000, uncertain: false });
  expect(clock(startAt - 3600_000, 290_000)).toEqual({ now: startAt + 290_000, uncertain: true });
  expect(clock(startAt + 291_000, 291_000).uncertain).toBe(true);
  expect(clock(startAt + 292_000, 0).now).toBe(startAt + 291_000);
  const paused = createSessionClock(startAt, 0);
  expect(paused(startAt + 60_000, 200).uncertain).toBe(true);
  expect(createSessionClock(startAt, NaN)(startAt + 30_000, NaN).uncertain).toBe(true);
});

test("old device keys remain quarantined, even when local storage is denied", () => {
  for (const file of [
    "src/services/cardiacResusStorage.ts",
    "src/services/arrestLease.ts",
    "public/watch.js",
  ]) {
    const source = readFileSync(join(process.cwd(), file), "utf8");
    expect(source).not.toMatch(
      /AsyncStorage|localStorage|sessionStorage|indexedDB|fetch\(|cardiac-resus\.(active|latest)\.v1/,
    );
  }
});
