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

test("repairs known old Jagtvej rows without losing published changes elsewhere", () => {
  const local = makeValidData("bundled-with-reviewed-jagtvej");
  local.byen.streetSample = [
    { street: "Jagtvej", bydel: "Nørrebro - indre", from: 2, to: 118, side: "even" },
    { street: "Jagtvej", bydel: "Østerbro - indre", from: 120, side: "even" },
    { street: "Jagtvej", bydel: "Nørrebro - ydre", side: "odd" },
  ];
  const canonicalEven = local.byen.streetSample.slice(0, 2);
  const oldOdd = { street: "Jagtvej (ulige)", bydel: "Nørrebro - ydre" };
  const duplicateRows = [
    { street: "Jagtvej (120-)", bydel: "Østerbro - indre" },
    { street: "Jagtvej (2-118)", bydel: "Nørrebro - indre" },
  ];
  const unrelated = { street: "Testvej", bydel: "Bispebjerg" };
  local.byen.aliases = { testvej: "testvej" };
  local.byen.streetSample.push(unrelated);
  for (const duplicates of [[], duplicateRows]) {
    const published = makeValidData("published");
    published.byen.aliases = { testvej: "testvej" };
    published.byen.streetSample = [...canonicalEven, oldOdd, ...duplicates, unrelated];
    published.region.map.Ballerup!.akutmodtagelse = "UNKNOWN";
    const update = resolveVisitationUpdate(published, null, local);
    expect(update.dataToCache).toEqual(published);
    expect(update.data.region).toEqual(published.region);
    expect(update.data.byen.map).toEqual(published.byen.map);
    expect(update.data.byen.aliases).toEqual(published.byen.aliases);
    expect(update.data.byen.streetSample).toEqual([unrelated, ...local.byen.streetSample.slice(0, 3)]);
    expect(resolveVisitationUpdate(null, published, local)).toEqual({ data: update.data, dataToCache: null });
    const corrected = { ...published, byen: { ...published.byen, streetSample: update.data.byen.streetSample } };
    expect(resolveVisitationUpdate(corrected, null, local)).toEqual({ data: corrected, dataToCache: corrected });
  }
});

test("unknown changed rules block only the affected street", () => {
  const local = makeValidData("bundled");
  local.byen.streetSample = [...local.byen.streetSample, { street: "Skellet", bydel: "Frederiksberg (post-nr.)", side: "odd" }];
  const published = makeValidData("published");
  published.byen.streetSample.push({ street: "Skellet", bydel: "Frederiksberg (post-nr.)", side: "even" });
  published.byen.aliases = { skellet: "testvej" };
  const update = resolveVisitationUpdate(published, null, local);
  expect(update.dataToCache).toEqual(published);
  expect(update.data.byen.aliases).toEqual({});
  expect(update.data.byen.streetSample).toEqual([
    published.byen.streetSample[0],
    expect.objectContaining({ street: "Skellet", unresolvedReason: expect.stringContaining("officielle visitationsvejledning") }),
  ]);
});

describe("publication boundaries", () => {
  const local = makeValidData("local");
  local.byen.streetSample.push({ street: "Hold", bydel: "Bispebjerg", unresolvedReason: "pending" },
    { street: "Split", bydel: "Bispebjerg", side: "odd" },
    { street: "Split", bydel: "Bispebjerg", side: "even", from: 6 });
  const snapshot = (version: string): BackendVisitationData => JSON.parse(JSON.stringify({ ...local, version }));
  test.each([
    ["single missing street", (next: BackendVisitationData): unknown => next.byen.streetSample.shift()],
    ["truncated parity", (next: BackendVisitationData): unknown => next.byen.streetSample.pop()],
    ["duplicate parity", (next: BackendVisitationData): unknown => next.byen.streetSample[3] = next.byen.streetSample[2]],
    ["altered boundary", (next: BackendVisitationData): unknown => next.byen.streetSample[3].from = 2],
    ["invalid number", (next: BackendVisitationData): unknown => next.byen.streetSample[3].from = 0],
    ["unresolved lifted", (next: BackendVisitationData): unknown => delete next.byen.streetSample[1].unresolvedReason],
    ["alias shortcut", (next: BackendVisitationData): unknown => next.byen.aliases = { hold: "testvej" }],
    ["extra geography", (next: BackendVisitationData): unknown => next.region.map.Allerød = { akutmodtagelse: "HEH" }],
    ["new assignment", (next: BackendVisitationData): unknown => next.region.map.Ballerup!.akutmodtagelse = "BBH"],
    ["missing category", (next: BackendVisitationData): unknown => next.region.categories = []],
    ["garbled date", (next: BackendVisitationData): unknown => next.effectiveFrom = "2026-02-31"],
    ["future", (next: BackendVisitationData): unknown => next.effectiveFrom = "9999-01-01"],
    ["expired", (next: BackendVisitationData): unknown => next.effectiveUntil = "2001-01-01"],
  ] as const)("rejects %s from the network and cache", (_label, change) => {
    const next = snapshot("v2");
    change(next);
    expect(resolveVisitationUpdate(next, null, local)).toEqual({ data: local, dataToCache: null });
    expect(resolveVisitationUpdate(null, next, local)).toEqual({ data: local, dataToCache: null });
  });
  test("cannot roll back, change a revision in place or restore a withdrawn assignment", () => {
    const previous = snapshot("published-v10");
    const withdrawn = snapshot("published-v11");
    withdrawn.region.map.Ballerup!.akutmodtagelse = "UNKNOWN";
    const backdated = snapshot("published-v12");
    backdated.updatedAt = "2026-07-01T00:00:00Z";
    for (const candidate of [snapshot("published-v2"), snapshot("v1"), backdated,
      { ...withdrawn, version: previous.version }]) {
      expect(resolveVisitationUpdate(candidate, previous, local)).toEqual({ data: previous, dataToCache: null });
    }
    expect(resolveVisitationUpdate(withdrawn, previous, local).dataToCache).toEqual(withdrawn);
    expect(resolveVisitationUpdate(snapshot("published-v12"), withdrawn, local).dataToCache).toBeNull();
  });
});
