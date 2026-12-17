const mockStorage = new Map<string, string>();
let mockRemoveShouldFail = false;

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((key: string) => Promise.resolve(mockStorage.get(key) ?? null)),
    setItem: jest.fn((key: string, value: string) => {
      mockStorage.set(key, value);
      return Promise.resolve();
    }),
    removeItem: jest.fn((key: string) => {
      if (mockRemoveShouldFail) return Promise.reject(new Error("remove failed"));
      mockStorage.delete(key);
      return Promise.resolve();
    }),
  },
}));

import { addAdrenalineTimerResetEvent, addArrestEvent, addCycleTimerResetEvent, createArrestSession, endArrestSession } from "../domain/cardiac-resus/session";
import {
  clearActiveArrestSession,
  clearClinicalSessionMemory,
  clearLatestArrestSession,
  getActiveArrestSession,
  getLatestArrestSession,
  purgeLegacyClinicalStorage,
  setClinicalSessionOwner,
  SUMMARY_RETENTION_MS,
  createSerializedArrestSessionWriter,
  inspectActiveArrestSession,
  parseStoredArrestSession,
  saveActiveArrestSession,
  saveEndedArrestSession,
  getLatestWatchSession,
  saveLatestWatchSession,
} from "./cardiacResusStorage";

const ACTIVE_KEY = "ambuassist.cardiac-resus.active.v1";
const LATEST_KEY = "ambuassist.cardiac-resus.latest.v1";

describe("CardiacResus storage", () => {
  beforeEach(() => {
    clearClinicalSessionMemory();
    setClinicalSessionOwner("synthetic:test");
    mockStorage.clear();
    mockRemoveShouldFail = false;
  });

  test("purges legacy clinical keys without loading their contents or unrelated preferences", async () => {
    for (const key of [ACTIVE_KEY, LATEST_KEY, "ambuassist.watch.last-simulation.v1", "ambuassist.watch.demo.v2", "ambuassist.watch.demo.v2.previous"]) {
      mockStorage.set(key, "SYNTHETIC_OLD_RECORD");
    }
    mockStorage.set("ambuassist.settings.v1", "keep");
    await expect(purgeLegacyClinicalStorage()).resolves.toBe(true);
    expect([...mockStorage.keys()]).toEqual(["ambuassist.settings.v1"]);
    const storage = require("@react-native-async-storage/async-storage").default;
    expect(storage.getItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  test("validates nested event timestamps", () => {
    const session = createArrestSession("2026-07-12T10:00:00.000Z");
    const invalid = { ...session, events: [{ ...session.events[0], occurredAt: "invalid" }] };
    expect(parseStoredArrestSession(JSON.stringify(invalid))).toBeNull();
  });

  test("safely converts an unknown legacy event to a note", () => {
    const session = createArrestSession("2026-07-12T10:00:00.000Z");
    const legacy = { ...session, events: [{ ...session.events[0], type: "legacy_unknown" }] };
    expect(parseStoredArrestSession(JSON.stringify(legacy))?.events[0]).toMatchObject({
      type: "free_note",
      note: "Ukendt tidligere hændelse: legacy_unknown",
    });
  });

  test("retains clinical events only in memory and removes the active reference on ending", async () => {
    const active = addArrestEvent(createArrestSession("2026-07-12T10:00:00.000Z"), "adrenaline_given", "2026-07-12T10:01:00.000Z");
    await saveActiveArrestSession(active);
    expect(await getActiveArrestSession()).toEqual(active);
    expect(mockStorage.size).toBe(0);
    const ended = endArrestSession(active, "2026-07-12T10:04:00.000Z");
    await expect(saveEndedArrestSession(ended)).resolves.toEqual({ activeDraftRemoved: true });
    expect(await getActiveArrestSession()).toBeNull();
    expect(await getLatestArrestSession()).toEqual(ended);
    expect(mockStorage.size).toBe(0);
    clearClinicalSessionMemory();
    expect(await getLatestArrestSession()).toBeNull();
  });

  test("isolates accounts and rejects queued writes after an identity change", async () => {
    const active = createArrestSession("2026-07-12T10:00:00.000Z");
    await saveActiveArrestSession(active);
    const writer = createSerializedArrestSessionWriter();
    const write = writer.save(addArrestEvent(active, "adrenaline_given", "2026-07-12T10:01:00.000Z"));
    setClinicalSessionOwner("synthetic:other");
    await expect(write).rejects.toThrow("context has changed");
    expect(await getActiveArrestSession()).toBeNull();
    expect(await getLatestArrestSession()).toBeNull();
    expect(mockStorage.size).toBe(0);
  });

  test("completed summaries expire, clear explicitly, and are erased on new sessions", async () => {
    jest.useFakeTimers();
    try {
      const session = createArrestSession(new Date());
      await saveActiveArrestSession(session);
      await saveEndedArrestSession(endArrestSession(session, new Date()));
      expect(await getLatestArrestSession()).not.toBeNull();
      jest.advanceTimersByTime(SUMMARY_RETENTION_MS);
      expect(await getLatestArrestSession()).toBeNull();
      const second = createArrestSession(new Date());
      await saveActiveArrestSession(second);
      await saveEndedArrestSession(endArrestSession(second, new Date()));
      await clearLatestArrestSession();
      expect(await getLatestArrestSession()).toBeNull();
      await saveActiveArrestSession(second);
      await saveEndedArrestSession(endArrestSession(second, new Date()));
      await saveActiveArrestSession(createArrestSession(new Date()));
      expect(await getLatestArrestSession()).toBeNull();
      expect(mockStorage.size).toBe(0);
    } finally { clearClinicalSessionMemory(); jest.useRealTimers(); }
  });

  test("fresh process with failed legacy cleanup refuses new session until retry", async () => {
    let store: typeof import("./cardiacResusStorage");
    jest.isolateModules(() => { store = require("./cardiacResusStorage"); });
    store!.setClinicalSessionOwner("synthetic:migration");
    mockStorage.set(ACTIVE_KEY, "old synthetic data");
    mockRemoveShouldFail = true;
    await expect(store!.inspectActiveArrestSession()).resolves.toEqual({ session: null, corrupted: true });
    await expect(store!.saveActiveArrestSession(createArrestSession(new Date()))).rejects.toThrow("cleanup failed");
    mockRemoveShouldFail = false;
    await store!.clearActiveArrestSession();
    expect(mockStorage.has(ACTIVE_KEY)).toBe(false);
  });

  test("accepts and preserves timer reset event types and cycle metadata", () => {
    let session = createArrestSession("2026-07-12T10:00:00.000Z");
    session = addArrestEvent(session, "adrenaline_given", "2026-07-12T10:01:00.000Z");
    session = addCycleTimerResetEvent(session, "2026-07-12T10:01:30.000Z");
    session = addAdrenalineTimerResetEvent(session, "2026-07-12T10:02:00.000Z");
    const parsed = parseStoredArrestSession(JSON.stringify(session));
    expect(parsed?.events.map((event) => event.type)).toEqual([
      "session_started", "adrenaline_given", "cycle_timer_reset", "adrenaline_timer_reset",
    ]);
    expect(parsed?.events[2].metadata).toEqual({ cycleNumberAtReset: 1 });
  });

  test("watch test import leaves active and latest clinical sessions untouched", async () => {
    const original = createArrestSession("2026-07-12T10:00:00.000Z");
    await saveActiveArrestSession(original);
    const activeBefore = await getActiveArrestSession(), latestBefore = await getLatestArrestSession();
    const watch = {...endArrestSession(original, "2026-07-12T10:05:00.000Z"), id:"watch-demo-123456789abc"};
    await saveLatestWatchSession(watch);
    expect((await getLatestWatchSession())?.id).toBe(watch.id);
    expect(await getActiveArrestSession()).toBe(activeBefore);
    expect(await getLatestArrestSession()).toBe(latestBefore);
    expect(mockStorage.size).toBe(0);
    setClinicalSessionOwner(null);
    expect(await getLatestWatchSession()).toBeNull();
    setClinicalSessionOwner("synthetic:test");
    await expect(saveEndedArrestSession(watch)).rejects.toThrow();
    await expect(saveActiveArrestSession({...watch,status:"active"})).rejects.toThrow();
    await expect(saveLatestWatchSession(endArrestSession(original, "2026-07-12T10:05:00.000Z"))).rejects.toThrow();
  });

  test("serialized writer cannot let an older slow save overwrite a newer session", async () => {
    const calls: number[] = [];
    const resolvers: Array<() => void> = [];
    const writer = createSerializedArrestSessionWriter(async (session) => {
      calls.push(session.events.length);
      await new Promise<void>((resolve) => resolvers.push(resolve));
    });
    const first = createArrestSession("2026-07-12T10:00:00.000Z");
    const second = addArrestEvent(first, "adrenaline_given", "2026-07-12T10:01:00.000Z");
    const firstWrite = writer.save(first);
    const secondWrite = writer.save(second);
    await Promise.resolve();
    await Promise.resolve();
    expect(calls).toEqual([1]);
    resolvers.shift()?.();
    await firstWrite;
    await Promise.resolve();
    await Promise.resolve();
    expect(calls).toEqual([1, 2]);
    resolvers.shift()?.();
    await secondWrite;
    await expect(writer.flush()).resolves.toBeUndefined();
  });

  test("serialized writer continues with a newer save after an earlier failure", async () => {
    const calls: number[] = [];
    const writer = createSerializedArrestSessionWriter(async (session) => {
      calls.push(session.events.length);
      if (calls.length === 1) throw new Error("first write failed");
    });
    const first = createArrestSession("2026-07-12T10:00:00.000Z");
    const second = addArrestEvent(first, "adrenaline_given", "2026-07-12T10:01:00.000Z");

    await expect(writer.save(first)).rejects.toThrow("first write failed");
    await expect(writer.save(second)).resolves.toBeUndefined();
    await expect(writer.flush()).resolves.toBeUndefined();
    expect(calls).toEqual([1, 2]);
  });
});

test("stored non-shock rhythm survives reload without becoming a shock",()=>{const s={schemaVersion:1,id:"watch-demo-123456789abc",startedAt:"2026-11-15T09:00:00.000Z",status:"ended",cycleDurationSeconds:120,endedAt:"2026-11-15T09:02:00.000Z",events:[{id:"r",type:"rhythm_check",source:"manual",occurredAt:"2026-11-15T09:01:00.000Z",elapsedSeconds:60,cycleNumber:1,note:"Stød ikke afgivet",metadata:{nonShockRhythm:"PEA",cycleNumberAtReset:1}}]};expect(parseStoredArrestSession(JSON.stringify(s))?.events[0]).toMatchObject({type:"rhythm_check",metadata:{nonShockRhythm:"PEA",cycleNumberAtReset:1}});});
