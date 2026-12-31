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
  getDocFromServer: (...args: unknown[]) => mockGetDoc(...args),
  getDocsFromServer: (...args: unknown[]) => mockGetDocs(...args),
  getDocs: (...args: unknown[]) => mockGetDocs(...args),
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
  loadVisitationSnapshot,
} from "./visitationService";
import type { BackendVisitationData } from "./visitationSchema";
import { getHospitalPhoneNumber, getHospitalPhoneNumbersByCode } from "../dev/hospitalNumbers";

import { BUNDLED_HOSPITAL_PHONE_NUMBERS } from "../data/hospitalPhoneData";
import { REGION_BYEN_MAP } from "../features/destination/data/regionByen";
import { REGION_MIDT_MAP } from "../features/destination/data/regionMidt";
import { REGION_NORD_MAP } from "../features/destination/data/regionNord";
import { REGION_SYD_MAP } from "../features/destination/data/regionSyd";

const mockGetItem = AsyncStorage.getItem as jest.Mock;
const mockSetItem = AsyncStorage.setItem as jest.Mock;

function cachedVisitation(version = "cached-v1"): BackendVisitationData {
  return {
    ...LOCAL_VISITATION_DATA,
    version,
  };
}

function visitationSnapshot(areas: Record<string, unknown>) {
  return { docs: Object.entries(areas).map(([id, data]) => ({ id, data: () => data })) };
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

    test("a coherent five-area legacy publication is required", async () => {
      const local = LOCAL_VISITATION_DATA;
      const updatedAt = "2026-07-02T00:00:00.000Z";
      mockGetDoc.mockResolvedValue({ data: () => ({ activeVersion: "v2", updatedAt }) });
      const area = (map: unknown) => ({ categories: local.region.categories, map, updatedAt });
      const areas = {
        byen: { ...local.byen, updatedAt },
        regionMidt: area(REGION_MIDT_MAP), regionNord: area(REGION_NORD_MAP),
        regionByen: area(REGION_BYEN_MAP), regionSyd: area(REGION_SYD_MAP),
      };
      mockGetDocs.mockResolvedValue(visitationSnapshot({ byen: areas.byen, regionMidt: area(local.region.map) }));
      expect((await loadVisitationSnapshot()).source).toBe("bundle");
      mockGetDocs.mockResolvedValue(visitationSnapshot({ ...areas, regionNord: { ...areas.regionNord, updatedAt: "older" } }));
      expect((await loadVisitationSnapshot()).source).toBe("bundle");
      expect(mockSetItem).not.toHaveBeenCalled();
      mockGetDocs.mockResolvedValue(visitationSnapshot(areas));
      expect(await loadVisitationSnapshot()).toMatchObject({ source: "firestore", data: { version: "v2" } });
      expect(mockSetItem).toHaveBeenCalledTimes(1);
    });

    test("a failed read withholds routing and a failed write is labelled", async () => {
      mockFetchPublishedVisitation.mockResolvedValue(cachedVisitation("published-v3"));
      mockGetItem.mockRejectedValueOnce(new Error("storage denied"));
      expect(await loadVisitationSnapshot()).toEqual({ source: "unavailable", reason: "unreadable" });
      expect(mockSetItem).not.toHaveBeenCalled();
      mockSetItem.mockRejectedValueOnce(new Error("quota"));
      expect(await loadVisitationSnapshot()).toMatchObject({ source: "portal", notSaved: true });
    });

    test("a late publication checks the cache again after download", async () => {
      let finish!: (data: BackendVisitationData) => void;
      mockFetchPublishedVisitation.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
      const lookup = loadVisitationSnapshot();
      mockGetItem.mockResolvedValue(JSON.stringify(cachedVisitation("published-v10")));
      finish(cachedVisitation("published-v9"));
      expect(await lookup).toMatchObject({ source: "cache", data: { version: "published-v10" } });
      expect(mockSetItem).not.toHaveBeenCalled();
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

    test.each(["{not-json", "{}", JSON.stringify({ ...LOCAL_VISITATION_DATA, region: { categories: [], map: {} } })])(
      "an unreadable or incomplete prior revision cannot be overwritten or silently rolled back",
      async cache => {
        mockGetItem.mockResolvedValue(cache);
        mockFetchPublishedVisitation.mockResolvedValue(cachedVisitation("published-v10"));
        expect(await loadVisitationSnapshot()).toEqual({ source: "unavailable", reason: "unreadable" });
        await expect(loadVisitationData()).rejects.toThrow("VISITATION_UNAVAILABLE");
        expect(mockSetItem).not.toHaveBeenCalled();
      },
    );

    test("expired withdrawals block bundle rollback until a valid successor preserves the hold", async () => {
      const withheld = JSON.parse(JSON.stringify(cachedVisitation("published-v10")));
      withheld.region.map.Ballerup.akutmodtagelse = "UNKNOWN";
      withheld.effectiveUntil = "2001-01-01";
      mockGetItem.mockResolvedValue(JSON.stringify(withheld));
      const blocked = { source: "unavailable", reason: "expired", version: "published-v10" };
      mockGetDoc.mockRejectedValue(new Error("offline"));
      expect(await loadVisitationSnapshot()).toEqual(blocked);
      mockFetchPublishedVisitation.mockResolvedValue(cachedVisitation("published-v11"));
      expect(await loadVisitationSnapshot()).toEqual(blocked);
      mockFetchPublishedVisitation.mockResolvedValue({ ...withheld, version: "published-v9", effectiveUntil: "2099-12-31" });
      expect(await loadVisitationSnapshot()).toEqual(blocked);
      expect(mockSetItem).not.toHaveBeenCalled();
      const successor = { ...withheld, version: "published-v11", effectiveUntil: "2099-12-31" };
      mockFetchPublishedVisitation.mockResolvedValue(successor);
      expect(await loadVisitationSnapshot()).toMatchObject({ source: "portal", data: successor });
      expect(mockSetItem).toHaveBeenCalledTimes(1);
    });

    test("uses bundled data only on confirmed cache absence when Firestore fails", async () => {
      mockGetItem.mockResolvedValue(null);
      mockGetDoc.mockRejectedValue(new Error("offline"));

      await expect(loadVisitationData()).resolves.toBe(LOCAL_VISITATION_DATA);
      expect(mockSetItem).not.toHaveBeenCalled();
    });
  });

  describe("operational contacts require a live active listing and independently documented role", () => {
    const line = BUNDLED_HOSPITAL_PHONE_NUMBERS.find(item => item.id === "BBH_trombolyse")!;
    const record = { ...line, active: true };
    const contact = SUPPORT_NUMBERS_FALLBACK.find(item => item.id === "cvi_byen")!;
    test("a matching active specialty is returned, never another specialty", async () => {
      mockGetDocs.mockResolvedValue(supportSnapshot([{ id: record.id, data: record }]));
      expect(await getHospitalPhoneNumber("BBH", "trombolyse")).toMatchObject(record);
      expect(await getHospitalPhoneNumber("BBH", "kardiologi")).toBeNull();
      expect(await getHospitalPhoneNumber("RH", "trombolyse")).toBeNull();
    });

    test("only a documented live switchboard in its effective period can serve as main", async () => {
      const main = BUNDLED_HOSPITAL_PHONE_NUMBERS.find(item => item.id === "GEH_main")!;
      const current = { ...main, active: true, effectiveFrom: "2020-01-01", effectiveUntil: "2099-12-31" };
      mockGetDocs.mockResolvedValue(supportSnapshot([{ id: main.id, data: current }]));
      expect(await getHospitalPhoneNumber("GEH", "other")).toMatchObject({ specialtyKey: "main" });
      mockGetDocs.mockResolvedValue(supportSnapshot([{ id: main.id, data: { ...current, effectiveUntil: undefined } }]));
      expect(await getHospitalPhoneNumber("GEH", "other")).toBeNull();
    });

    test.each([
      { active: "false" }, { active: false }, { deleted: true }, { tombstone: true },
      { phone: 1 }, { phone: line.phone + ",1" }, { phone: contact.phone },
      { source: "unknown" }, { scope: "other" }, { effectiveFrom: "9999-01-01" },
      { effectiveUntil: "2001-10-10" }, { effectiveUntil: "2001-02-29" },
      { hospitalCode: "RH" }, { specialtyKey: "main" }, { displayNameDa: null },
    ])("rejects contradictory or unsafe contact metadata %o", async override => {
      mockGetDocs.mockResolvedValue(supportSnapshot([{ id: line.id, data: { ...record, ...override } }]));
      expect(await getHospitalPhoneNumbersByCode("BBH")).toEqual([]);
    });

    test("missing, contradictory and mislabeled records are withheld", async () => {
      const trauma = BUNDLED_HOSPITAL_PHONE_NUMBERS.find(item => item.id === "RH_main")!;
      for (const records of [[], [{ id: trauma.id, data: { ...trauma, active: true } }],
        [{ id: record.id, data: record }, { id: "inactive", data: { ...record, active: false } }]]) {
        mockGetDocs.mockResolvedValue(supportSnapshot(records));
        expect(await getHospitalPhoneNumbersByCode("BBH")).toEqual([]);
        expect(await getHospitalPhoneNumbersByCode("RH")).toEqual([]);
      }
    });

    test("support numbers do not repopulate from an old cache after deactivation", async () => {
      mockGetItem.mockResolvedValue(JSON.stringify([contact]));
      mockGetDocs.mockResolvedValue(supportSnapshot([{ id: contact.id, data: contact }]));
      expect(await getSupportNumbers()).toEqual([expect.objectContaining(contact)]);
      for (const data of [{ ...contact, active: false }, { ...contact, tombstone: true },
        { ...contact, phone: contact.phone + "#1" }, { ...contact, scope: "unrelated" }]) {
        mockGetDocs.mockResolvedValue(supportSnapshot([{ id: contact.id, data }]));
        expect(await getSupportNumbers()).toEqual([]);
      }
      mockGetDocs.mockResolvedValue(supportSnapshot([]));
      expect(await getSupportNumbers()).toEqual([]);
      mockGetDocs.mockRejectedValue(new Error("offline"));
      expect(await getSupportNumbers()).toEqual([]);
      expect(mockGetItem).not.toHaveBeenCalled();
    });
  });

  test("preserves validated fallbacks when Firestore explicitly denies access", async () => {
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

  test("offline cannot reactivate a stale bundled number", async () => {
    mockGetDocs.mockRejectedValue(new Error("offline"));
    expect(await getHospitalPhoneNumbersByCode("BBH")).toEqual([]);
  });
});
