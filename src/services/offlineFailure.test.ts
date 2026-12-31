const mockGetDoc = jest.fn();
const mockGetDocs = jest.fn();
const mockFetchPublishedVisitation = jest.fn();

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("firebase/firestore", () => ({
  collection: jest.fn(() => ({})),
  doc: jest.fn(() => ({})),
  getDoc: (...args: unknown[]) => mockGetDoc(...args),
  getDocs: (...args: unknown[]) => mockGetDocs(...args),
  getDocsFromServer: (...args: unknown[]) => mockGetDocs(...args),
  query: jest.fn((value) => value),
  where: jest.fn(() => ({})),
}));

jest.mock("../lib/firebase", () => ({ db: {} }), { virtual: true });
jest.mock("./visitationRemote", () => ({
  fetchPublishedVisitation: (...args: unknown[]) => mockFetchPublishedVisitation(...args),
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { SUPPORT_NUMBERS_FALLBACK } from "../data/supportNumbersFallback";
import { getReference } from "./referenceService";
import { getSupportNumbers } from "./supportNumbers";
import {
  LOCAL_VISITATION_DATA,
  loadVisitationData,
} from "./visitationService";
import type { BackendVisitationData } from "./visitationSchema";
import { getHospitalPhoneNumbersByCode } from "../dev/hospitalNumbers";

const mockGetItem = AsyncStorage.getItem as jest.Mock;
const mockSetItem = AsyncStorage.setItem as jest.Mock;

function cachedVisitation(version = "cached-v1"): BackendVisitationData {
  return {
    ...LOCAL_VISITATION_DATA,
    version,
  };
}

function visitationSnapshot(areas: Record<string, unknown>) {
  return {
    forEach: (callback: (areaDoc: { id: string; data: () => unknown }) => void) => {
      Object.entries(areas).forEach(([id, data]) => {
        callback({ id, data: () => data });
      });
    },
  };
}

function supportSnapshot(entries: Array<{ id: string; data: unknown }>) {
  return {
    docs: entries.map((entry) => ({
      id: entry.id,
      data: () => entry.data,
    })),
  };
}

describe("offline and failure behavior", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetItem.mockResolvedValue(null);
    mockSetItem.mockResolvedValue(undefined);
    mockFetchPublishedVisitation.mockResolvedValue(null);
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("visitation fallback chain", () => {
    test("uses and caches the authenticated Portal snapshot before the legacy Firestore source", async () => {
      const published = cachedVisitation("published-v3");
      mockFetchPublishedVisitation.mockResolvedValue(published);

      await expect(loadVisitationData()).resolves.toEqual(published);
      expect(mockSetItem).toHaveBeenCalledWith(
        "ambuassist_visitation_regionh_v1",
        JSON.stringify(published),
      );
      expect(mockGetDoc).not.toHaveBeenCalled();
    });

    test("keeps the previous validated version when a published update is malformed and legacy loading fails", async () => {
      const cached = cachedVisitation("published-v2");
      mockGetItem.mockResolvedValue(JSON.stringify(cached));
      mockFetchPublishedVisitation.mockResolvedValue({ version: "published-v3", byen: {}, region: {} });
      mockGetDoc.mockRejectedValue(new Error("legacy source unavailable"));

      await expect(loadVisitationData()).resolves.toEqual(cached);
      expect(mockSetItem).not.toHaveBeenCalled();
    });

    test("uses valid remote data first and caches it", async () => {
      const local = LOCAL_VISITATION_DATA;
      mockGetItem.mockResolvedValue(JSON.stringify(cachedVisitation()));
      mockGetDoc.mockResolvedValue({
        exists: () => true,
        data: () => ({
          activeVersion: "remote-v2",
          updatedAt: "2026-07-02T00:00:00.000Z",
        }),
      });
      mockGetDocs.mockResolvedValue(
        visitationSnapshot({
          byen: local.byen,
          regionMidt: local.region,
        }),
      );

      const result = await loadVisitationData();

      expect(result.version).toBe("remote-v2");
      expect(mockSetItem).toHaveBeenCalledTimes(1);
    });

    test("uses validated cache when Firestore is unavailable", async () => {
      const cached = cachedVisitation();
      mockGetItem.mockResolvedValue(JSON.stringify(cached));
      mockGetDoc.mockRejectedValue(new Error("offline"));

      await expect(loadVisitationData()).resolves.toEqual(cached);
      expect(mockSetItem).not.toHaveBeenCalled();
    });

    test("rejects malformed remote data without overwriting cache", async () => {
      const cached = cachedVisitation();
      mockGetItem.mockResolvedValue(JSON.stringify(cached));
      mockGetDoc.mockResolvedValue({
        exists: () => true,
        data: () => ({ activeVersion: "bad-remote" }),
      });
      mockGetDocs.mockResolvedValue(
        visitationSnapshot({
          byen: { categories: "invalid", map: {}, streetSample: [] },
          regionMidt: { categories: [], map: {} },
        }),
      );

      await expect(loadVisitationData()).resolves.toEqual(cached);
      expect(mockSetItem).not.toHaveBeenCalled();
    });

    test.each([
      ["corrupted", "{not-json"],
      ["missing", null],
    ])("uses bundled data when cache is %s and Firestore fails", async (_case, cache) => {
      mockGetItem.mockResolvedValue(cache);
      mockGetDoc.mockRejectedValue(new Error("offline"));

      await expect(loadVisitationData()).resolves.toBe(LOCAL_VISITATION_DATA);
      expect(mockSetItem).not.toHaveBeenCalled();
    });
  });

  describe("support-number containment", () => {
    const valid = SUPPORT_NUMBERS_FALLBACK.find(item => item.id === "cvi_syd")!;
    const cached = JSON.stringify([valid]);
    test("returns an existing source-matched active contact only after a fresh server read", async () => {
      const { id, ...entry } = valid;
      mockGetItem.mockResolvedValue(cached);
      mockGetDocs.mockResolvedValue(supportSnapshot([{ id, data: { ...entry, active: true } }]));
      await expect(getSupportNumbers()).resolves.toEqual([expect.objectContaining({ id, phone: valid.phone })]);
      expect(mockSetItem).not.toHaveBeenCalled();
    });
    test.each([
      ["unavailable", null],
      ["empty", []],
      ["inactive", [{ id: valid.id, data: { ...valid, active: false } }]],
      ["unknown", [{ id: "unverified", data: { ...valid, active: true } }]],
      ["changed role", [{ id: valid.id, data: { ...valid, nameDa: "Other", active: true } }]],
      ["changed number", [{ id: valid.id, data: { ...valid, phone: "+4512345678", active: true } }]],
    ])("withholds %s rather than falling back to stored or bundled numbers", async (_label, payload) => {
      mockGetItem.mockResolvedValue(cached);
      if (payload === null) mockGetDocs.mockRejectedValue(new Error("offline"));
      else mockGetDocs.mockResolvedValue(supportSnapshot(payload as Array<{id: string; data: unknown}>));
      await expect(getSupportNumbers()).resolves.toEqual([]);
      expect(mockSetItem).not.toHaveBeenCalled();
    });
  });
  test("preserves validated location fallback but refuses historical contacts after access denial", async () => {
    const permissionDenied = Object.assign(new Error("permission denied"), { code: "permission-denied" });
    mockGetDoc.mockRejectedValue(permissionDenied);
    mockGetDocs.mockRejectedValue(permissionDenied);
    await expect(loadVisitationData()).resolves.toBe(LOCAL_VISITATION_DATA);
    await expect(getSupportNumbers()).resolves.toEqual([]);
    await expect(getReference("news2")).resolves.toBeNull();
    const numbers = await getHospitalPhoneNumbersByCode("BBH");
    expect(numbers).toEqual([]);
    expect(mockSetItem).not.toHaveBeenCalled();
  });

  test("returns no clinical reference when Firestore is unavailable", async () => {
    mockGetDoc.mockRejectedValue(new Error("offline"));

    await expect(getReference("news2")).resolves.toBeNull();
  });

  test("uses complete bundled hospital numbers when Firestore is unavailable", async () => {
    mockGetDocs.mockRejectedValue(new Error("offline"));

    const numbers = await getHospitalPhoneNumbersByCode("BBH");

    expect(numbers.length).toBeGreaterThan(1);
    expect(numbers.every((item) => item.source === "bundled")).toBe(true);
    expect(numbers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ specialtyKey: "main" }),
        expect.objectContaining({ specialtyKey: "kardiologi" }),
      ]),
    );
  });
});
