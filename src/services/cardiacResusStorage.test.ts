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
    mockStorage.clear();
    mockRemoveShouldFail = false;
  });

  test("detects malformed active storage and allows it to be cleared", async () => {
    mockStorage.set(ACTIVE_KEY, "{bad json");
    await expect(inspectActiveArrestSession()).resolves.toEqual({ session: null, corrupted: true });
    await clearActiveArrestSession();
    await expect(inspectActiveArrestSession()).resolves.toEqual({ session: null, corrupted: false });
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

  test("saves an ended summary and removes the active draft", async () => {
    const active = createArrestSession("2026-07-12T10:00:00.000Z");
    await saveActiveArrestSession(active);
    const result = await saveEndedArrestSession(endArrestSession(active, "2026-07-12T10:04:00.000Z"));
    expect(result).toEqual({ activeDraftRemoved: true });
    expect(mockStorage.has(ACTIVE_KEY)).toBe(false);
    expect(mockStorage.has(LATEST_KEY)).toBe(true);
  });

  test("reports partial success when latest saves but active deletion fails", async () => {
    const active = createArrestSession("2026-07-12T10:00:00.000Z");
    await saveActiveArrestSession(active);
    mockRemoveShouldFail = true;
    const result = await saveEndedArrestSession(endArrestSession(active, "2026-07-12T10:04:00.000Z"));
    expect(result).toEqual({ activeDraftRemoved: false });
    expect(mockStorage.has(LATEST_KEY)).toBe(true);
    expect(mockStorage.has(ACTIVE_KEY)).toBe(true);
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
    await saveEndedArrestSession(endArrestSession(original, "2026-07-12T10:04:00.000Z"));
    await saveActiveArrestSession(original);
    const activeBefore = mockStorage.get(ACTIVE_KEY), latestBefore = mockStorage.get(LATEST_KEY);
    const watch = {...endArrestSession(original, "2026-07-12T10:05:00.000Z"), id:"watch-demo-123456789abc"};
    await saveLatestWatchSession(watch);
    expect((await getLatestWatchSession())?.id).toBe(watch.id);
    expect(mockStorage.get(ACTIVE_KEY)).toBe(activeBefore);
    expect(mockStorage.get(LATEST_KEY)).toBe(latestBefore);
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
