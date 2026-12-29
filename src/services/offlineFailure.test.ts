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
  query: jest.fn((value) => value),
  where: jest.fn(() => ({})),
}));

jest.mock("../lib/firebase", () => ({ db: {} }), { virtual: true });
jest.mock("./visitationRemote", () => ({
  fetchPublishedVisitation: (...args: unknown[]) => mockFetchPublishedVisitation(...args),
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { NEW_SUPPORT_NUMBERS, SUPPORT_NUMBERS_FALLBACK } from "../data/supportNumbersFallback";
import { getReference } from "./referenceService";
import { getSupportNumbers } from "./supportNumbers";
import {
  LOCAL_VISITATION_DATA,
  loadVisitationData,
} from "./visitationService";
import { hasVisitationCoverage, type BackendVisitationData } from "./visitationSchema";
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
    test("the bundled Region H table and aliases round-trip under the existing namespace", async () => {
      const local = LOCAL_VISITATION_DATA;
      expect(hasVisitationCoverage(local, local)).toBe(true);
      const cache = cachedVisitation();
      const incomplete = {
        ...cache,
        byen: { ...cache.byen, streetSample: cache.byen.streetSample.slice(1) },
      };
      mockGetItem.mockResolvedValue(JSON.stringify(incomplete));
      mockFetchPublishedVisitation.mockResolvedValue({
        ...cache, byen: { ...cache.byen, aliases: {} },
      });
      mockGetDoc.mockRejectedValue(new Error("offline"));
      await expect(loadVisitationData()).resolves.toBe(local);
      expect(mockGetItem).toHaveBeenCalledWith("ambuassist_visitation_regionh_v1");
      expect(jest.requireMock("firebase/firestore").doc).toHaveBeenCalledWith(
        expect.anything(), "visitation_regions", "regionh",
      );
      expect(mockSetItem).not.toHaveBeenCalled();
    });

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

  describe("support-number fallback chain", () => {
    const cached = [
      {
        id: "cached",
        nameDa: "Cache",
        nameEn: "Cache",
        phone: "+4511111111",
        active: true,
      },
    ];

    test("uses valid remote data first and caches it", async () => {
      mockGetItem.mockResolvedValue(JSON.stringify(cached));
      mockGetDocs.mockResolvedValue(
        supportSnapshot([
          {
            id: "remote",
            data: {
              nameDa: "Remote",
              nameEn: "Remote",
              phone: "+4522222222",
              active: true,
            },
          },
        ]),
      );

      await expect(getSupportNumbers()).resolves.toEqual([
        ...NEW_SUPPORT_NUMBERS,
        expect.objectContaining({ id: "remote" }),
      ]);
      expect(mockSetItem).toHaveBeenCalledTimes(1);
    });

    test("empty offline snapshots never replace the validated or bundled directory", async () => {
      mockGetDocs.mockResolvedValue({ docs: [], metadata: { fromCache: true } });
      mockGetItem.mockResolvedValueOnce(JSON.stringify(cached));
      await expect(getSupportNumbers()).resolves.toEqual([...NEW_SUPPORT_NUMBERS, ...cached]);
      await expect(getSupportNumbers()).resolves.toEqual(SUPPORT_NUMBERS_FALLBACK);
      expect(mockSetItem).not.toHaveBeenCalled();
    });

    test("explicitly disabled contacts remain disabled in the offline cache", async () => {
      const inactive = SUPPORT_NUMBERS_FALLBACK.map((item) => ({ ...item, active: false }));
      mockGetDocs.mockResolvedValueOnce(supportSnapshot(inactive.map(({ id, ...data }) => ({ id, data }))));
      await expect(getSupportNumbers()).resolves.toEqual([]);
      expect(mockSetItem).toHaveBeenCalledTimes(1);
      mockGetItem.mockResolvedValueOnce(mockSetItem.mock.calls[0][1]);
      mockGetDocs.mockResolvedValueOnce({ docs: [], metadata: { fromCache: true } });
      await expect(getSupportNumbers()).resolves.toEqual([]);
      expect(mockSetItem).toHaveBeenCalledTimes(1);
    });

    test("remote inactive contacts and matching phone numbers override bundled additions", async () => {
      const disabled = { ...NEW_SUPPORT_NUMBERS[0], active: false };
      const duplicate = { ...NEW_SUPPORT_NUMBERS[1], id: "remote-trauma", phone: NEW_SUPPORT_NUMBERS[1].phone.slice(3) };
      mockGetDocs.mockResolvedValue(supportSnapshot([disabled, duplicate].map(({ id, ...data }) => ({ id, data }))));
      const result = await getSupportNumbers();
      expect(result.map(item => item.id)).not.toContain(disabled.id);
      expect(result.map(item => item.id)).not.toContain(NEW_SUPPORT_NUMBERS[1].id);
      expect(result.map(item => item.id)).toContain(duplicate.id);
      expect(result).toHaveLength(3);
    });

    test("uses validated cache when Firestore is unavailable", async () => {
      mockGetItem.mockResolvedValue(JSON.stringify(cached));
      mockGetDocs.mockRejectedValue(new Error("offline"));

      await expect(getSupportNumbers()).resolves.toEqual([...NEW_SUPPORT_NUMBERS, ...cached]);
      expect(mockSetItem).not.toHaveBeenCalled();
    });

    test("rejects a partially malformed remote payload and keeps cache", async () => {
      mockGetItem.mockResolvedValue(JSON.stringify(cached));
      mockGetDocs.mockResolvedValue(
        supportSnapshot([
          {
            id: "valid",
            data: {
              nameDa: "Valid",
              nameEn: "Valid",
              phone: "+4533333333",
              active: true,
            },
          },
          {
            id: "invalid",
            data: { nameDa: "Missing fields", active: true },
          },
        ]),
      );

      await expect(getSupportNumbers()).resolves.toEqual([...NEW_SUPPORT_NUMBERS, ...cached]);
      expect(mockSetItem).not.toHaveBeenCalled();
    });

    test.each([
      ["corrupted", "not-json"],
      ["missing", null],
    ])("uses bundled numbers when cache is %s and Firestore fails", async (_case, cache) => {
      mockGetItem.mockResolvedValue(cache);
      mockGetDocs.mockRejectedValue(new Error("offline"));

      await expect(getSupportNumbers()).resolves.toEqual(
        SUPPORT_NUMBERS_FALLBACK,
      );
      expect(mockSetItem).not.toHaveBeenCalled();
    });
  });

  test("reads neither fabricate a revision time nor attach another tool's sources", async () => {
    mockGetDoc.mockResolvedValueOnce({ exists: () => true, data: () => ({ key: "dest" }) });
    await expect(getReference("dest")).resolves.toMatchObject({ updatedAt: "" });
    mockGetDoc.mockResolvedValueOnce({ exists: () => true, data: () => ({ key: "wjd" }) });
    await expect(getReference("dest")).resolves.toBeNull();
    mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ updatedAt: "2026-03-04", reviewDate: "2026-03-02" }),
    });
    await expect(getReference("dest")).resolves.toMatchObject({
      key: "dest", updatedAt: "2026-03-04", reviewDate: "2026-03-02",
    });
  });

  test.each([true, false])("a disabled hospital list does not fall back to active numbers (cached %s)", async (fromCache) => {
    mockGetDocs.mockResolvedValueOnce({
      docs: [{ id: "BBH_neuro", data: () => ({ hospitalCode: "BBH", phone: "+4512345678", active: false }) }],
      metadata: { fromCache },
    });
    await expect(getHospitalPhoneNumbersByCode("BBH")).resolves.toEqual([]);
  });

  test("legacy dummy hospital numbers are never offered alongside real contacts or alone", async () => {
    const row = (phone: string) => ({
      id: phone, data: () => ({ hospitalCode: "BBH", phone, active: true }),
    });
    mockGetDocs.mockResolvedValueOnce({
      docs: [row("+4500000002"), row("00 00 01 03"), row("+4512345678")],
    });
    expect((await getHospitalPhoneNumbersByCode("BBH")).map((s) => s.phone)).toEqual(["+4512345678"]);
    mockGetDocs.mockResolvedValueOnce({ docs: [row("+45 00 00 00 02")] });
    const fallback = await getHospitalPhoneNumbersByCode("BBH");
    expect(fallback.length).toBeGreaterThan(0);
    expect(fallback.every((s) => s.source === "bundled")).toBe(true);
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
