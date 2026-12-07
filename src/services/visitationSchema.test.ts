import {
  parseVisitationData,
  resolveVisitationUpdate,
  type BackendVisitationData,
} from "./visitationSchema";

function makeValidData(version: string): BackendVisitationData {
  return {
    version,
    updatedAt: "2026-07-02T00:00:00.000Z",
    byen: {
      categories: [{ key: "hospital", labelKey: "dest_cat_hospital" }],
      map: {
        Bispebjerg: { hospital: "BBH" },
      },
      streetSample: [{ street: "Testvej", bydel: "Bispebjerg" }],
    },
    region: {
      categories: [
        { key: "akutmodtagelse", labelKey: "dest_reg_akutmodtagelse" },
      ],
      map: {
        Ballerup: { akutmodtagelse: "HEH" },
      },
    },
  } as BackendVisitationData;
}

describe("visitation data schema", () => {
  test("accepts valid visitation data without changing assignments", () => {
    const data = makeValidData("valid-v1");

    expect(parseVisitationData(data)).toEqual(data);
    expect(resolveVisitationUpdate(data, null, makeValidData("local"))).toEqual({
      data,
      dataToCache: data,
    });
  });

  test.each([
    { version: "bad", byen: null, region: {} },
    { ...makeValidData("bad-code"), byen: {
      ...makeValidData("bad-code").byen,
      map: { Bispebjerg: { hospital: "NOT_A_HOSPITAL" } },
    } },
    { ...makeValidData("bad-category"), region: {
      ...makeValidData("bad-category").region,
      categories: [{ key: "unknown_category", labelKey: "unknown" }],
    } },
  ])("rejects malformed visitation data", (data) => {
    expect(parseVisitationData(data)).toBeNull();
  });

  test("uses a known-good cache when remote data is invalid", () => {
    const cached = makeValidData("cached-good");
    const local = makeValidData("local");
    const malformedRemote = { version: "remote-bad", byen: {}, region: {} };

    const update = resolveVisitationUpdate(malformedRemote, cached, local);

    expect(update.data).toBe(cached);
    expect(update.dataToCache).toBeNull();
  });

  test("uses local data when remote data is invalid and no cache exists", () => {
    const local = makeValidData("local");
    const update = resolveVisitationUpdate({}, null, local);

    expect(update.data).toBe(local);
    expect(update.dataToCache).toBeNull();
  });

  test("rejects incomplete but schema-valid snapshots and incomplete caches", () => {
    const local = makeValidData("local");
    const completeCache = makeValidData("complete-cache");
    const incomplete = {
      ...makeValidData("remote-incomplete"),
      region: { ...local.region, map: {} },
    };
    expect(parseVisitationData(incomplete)).not.toBeNull();
    expect(resolveVisitationUpdate(incomplete, completeCache, local)).toEqual({
      data: completeCache, dataToCache: null,
    });
    expect(resolveVisitationUpdate(incomplete, incomplete, local)).toEqual({
      data: local, dataToCache: null,
    });
  });

  test("rejects missing category cells and an empty street table", () => {
    const local = makeValidData("local");
    const emptyStreetTable = {
      ...local, byen: { ...local.byen, streetSample: [] },
    };
    const missingCategory = {
      ...local, region: { ...local.region, map: { Ballerup: {} } },
    };
    for (const remote of [emptyStreetTable, missingCategory]) {
      expect(resolveVisitationUpdate(remote, null, local)).toEqual({
        data: local, dataToCache: null,
      });
    }
  });

  test("preserves explicit unknown and changed published destinations", () => {
    const local = makeValidData("local");
    const published = {
      ...makeValidData("published"),
      region: {
        ...local.region,
        map: { Ballerup: { akutmodtagelse: "UNKNOWN" } },
      },
    };
    expect(resolveVisitationUpdate(published, null, local)).toEqual({
      data: published, dataToCache: published,
    });
  });

  test("rejects an oversized remote street-rule collection", () => {
    const data = makeValidData("oversized");
    const oversized = {
      ...data,
      byen: {
        ...data.byen,
        streetSample: Array.from(
          { length: 10_001 },
          (_, index) => ({ street: `Testvej ${index}`, bydel: "Bispebjerg" }),
        ),
      },
    };

    expect(parseVisitationData(oversized)).toBeNull();
  });
});

test("older or conflicting Jagtvej snapshots cannot replace the reviewed routing", () => {
  const local = makeValidData("bundled-with-reviewed-jagtvej");
  local.byen.streetSample = [
    { street: "Jagtvej", bydel: "Nørrebro - indre", from: 2, to: 118, side: "even" },
    { street: "Jagtvej", bydel: "Østerbro - indre", from: 120, side: "even" },
    { street: "Jagtvej", bydel: "Ydre Nørrebro", side: "odd" },
  ];
  const publish = (streetSample: BackendVisitationData["byen"]["streetSample"]) => ({
    ...local, version: "published", byen: { ...local.byen, streetSample },
  });
  const old = publish([
    ...local.byen.streetSample.slice(0, 2),
    { street: "Jagtvej (ulige)", bydel: "Ydre Nørrebro" },
  ]);
  const conflict = publish([
    ...local.byen.streetSample,
    { street: "Jagtvej", bydel: "Indre Østerbro", from: 121, side: "odd" },
  ]);
  for (const data of [old, conflict]) {
    expect(parseVisitationData(data)).not.toBeNull();
    expect(resolveVisitationUpdate(data, old, local)).toEqual({ data: local, dataToCache: null });
  }
  const corrected = publish(local.byen.streetSample);
  expect(resolveVisitationUpdate(corrected, old, local)).toEqual({
    data: corrected, dataToCache: corrected,
  });
});

test("a stale unbounded row cannot replace a reviewed street rule", () => {
  const local = makeValidData("bundled");
  local.byen.streetSample = [{ street: "Jernbane Allé", bydel: "Vanløse", from: 3, side: "odd" }];
  const remote = makeValidData("older");
  remote.byen.streetSample = [{ street: "Jernbane Allé", bydel: "Vanløse" }];
  expect(resolveVisitationUpdate(remote, remote, local)).toEqual({ data: local, dataToCache: null });
});
