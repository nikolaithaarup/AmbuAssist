import { demoBusinesses } from "./demo";
import { copenhagenDay, findPlaces, mapLinks, readPublished, type Branch, type Filters } from "./directory";
import published from "./published.json";

const branch = {
  id: "test-north",
  area: "herlev",
  address: "Prøvevej 1 & 2, 2730 Herlev",
  offer: "5 %",
  scope: "Kaffe",
  instructions: "Kom i uniform.",
  purchase: "I butikken",
  status: "confirmed",
  approved: true,
  listingApproved: true,
  verified: true,
} as const;
const shop = { id: "test-cafe", name: "Testcafé", categories: ["coffee"], branches: [branch] };
const catalogue = (changes: Record<string, unknown>) => [{ ...shop, branches: [{ ...branch, ...changes }] }];

describe("public catalogue", () => {
  test("the bundled JSON is empty or consists entirely of publishable records", () => {
    // Validate each branch during its own window, independent of today's date.
    // Use the entire catalogue each time to catch private fields or duplicate IDs.
    type ValidityWindow = Pick<Branch, "id" | "confirmedOn" | "startsOn" | "endsOn">;
    const records: { branches: ValidityWindow[] }[] = published;
    expect(Array.isArray(records)).toBe(true);
    for (const record of records) {
      expect(record.branches.length).toBeGreaterThan(0);
      for (const entry of record.branches) {
        const start = [entry.confirmedOn, entry.startsOn].filter(Boolean).sort().pop();
        const shops = readPublished(records, start ?? entry.endsOn);
        expect(shops.flatMap((s) => s.branches.map((b) => b.id))).toContain(entry.id);
      }
    }
  });

  test("a complete, explicitly approved offer does not require hours, GPS or end date", () => {
    expect(readPublished([shop])[0].branches[0]).toMatchObject(branch);
  });

  test.each(["status", "approved", "listingApproved", "verified", "instructions", "purchase", "scope"])(
    "missing %s prevents publication",
    (field) => {
      expect(readPublished(catalogue({ [field]: undefined }))).toEqual([]);
    },
  );
  test.each(["approved", "listingApproved", "verified"])("%s must be a positive boolean", (field) => {
    expect(readPublished(catalogue({ [field]: false }))).toEqual([]);
    expect(readPublished(catalogue({ [field]: "true" }))).toEqual([]);
  });
  test.each(["draft", "pending", "expired", "withdrawn"])(
    "a %s branch cannot leak via another branch or its details",
    (status) => {
      const sibling = { ...branch, id: "test-west", status, instructions: "Hidden" };
      const result = readPublished([{ ...shop, branches: [sibling, branch] }]);
      expect(result[0].branches.map((b) => b.id)).toEqual([branch.id]);
      expect(readPublished(catalogue({ status }))).toEqual([]);
    },
  );

  test("a 2026 offer expires at Copenhagen midnight, eight hours before the duty change", () => {
    const input = catalogue({ endsOn: "2026-12-31" });
    expect(readPublished(input, copenhagenDay(new Date("2026-12-31T22:59:59.999Z")))).toHaveLength(1);
    expect(readPublished(input, copenhagenDay(new Date("2026-12-31T23:00:00Z")))).toHaveLength(0);
  });

  test("dates are inclusive and use Copenhagen midnight in both winter and summer", () => {
    expect(copenhagenDay(new Date("2028-01-01T22:59:59Z"))).toBe("2028-01-01");
    expect(copenhagenDay(new Date("2028-01-01T23:00:00Z"))).toBe("2028-01-02");
    expect(copenhagenDay(new Date("2028-07-01T22:00:00Z"))).toBe("2028-07-02");
    const input = catalogue({ startsOn: "2028-02-29", endsOn: "2028-03-01" });
    expect(readPublished(input, "2028-02-28")).toHaveLength(0);
    expect(readPublished(input, "2028-02-29")).toHaveLength(1);
    expect(readPublished(input, "2028-03-01")).toHaveLength(1);
    expect(readPublished(input, "2028-03-02")).toHaveLength(0);
    expect(readPublished(catalogue({ confirmedOn: "2028-03-01" }), "2028-02-29")).toEqual([]);
  });

  test.each([
    { startsOn: "2027-02-29" },
    { endsOn: "2028-13-01" },
    { confirmedOn: "02/01/2028" },
    { source: "internal-record" },
    { contactPerson: "Test" },
    { notes: "private" },
    { scope: "Write to test@example.invalid" },
    { instructions: "  " },
    { point: { latitude: 55, longitude: 12, verified: false } },
    { point: { latitude: 55, longitude: 181, verified: true } },
  ])("rejects malformed or private data %j", (changes) => {
    expect(readPublished(catalogue(changes), "2028-01-02")).toEqual([]);
  });

  test("no private business metadata, embedded credentials or unsafe links", () => {
    expect(readPublished([{ ...shop, correspondence: "Private" }])).toEqual([]);
    expect(readPublished([{ ...shop, website: "https://user@example.invalid" }])).toEqual([]);
    expect(readPublished([{ ...shop, website: "javascript:alert(1)" }])).toEqual([]);
  });

  test("business and branch IDs must be unique, stable slugs outside the demo namespace", () => {
    expect(readPublished([shop, { ...shop, id: "second" }])).toEqual([]);
    expect(readPublished([shop, ...catalogue({ id: "second" })])).toEqual([]);
    expect(readPublished(catalogue({ id: shop.id }))).toEqual([]);
    for (const id of ["", "demo-fiction", "bad id", "a/b"]) {
      expect(readPublished([{ ...shop, id }])).toEqual([]);
      expect(readPublished(catalogue({ id }))).toEqual([]);
    }
  });
});

const demo = demoBusinesses("da");
const search = (filters: Partial<Filters> = {}, distances = new Map<string, number>()) =>
  findPlaces(demo, { category: "all", area: "all", query: "", ...filters }, distances);

describe("fictional directory", () => {
  test("fixtures stay distinct from public data and translations share unique IDs", () => {
    const ids = (shops: typeof demo) => shops.flatMap((s) => [s.id, ...s.branches.map((b) => b.id)]);
    expect(ids(demoBusinesses("en"))).toEqual(ids(demo));
    expect(new Set(ids(demo)).size).toBe(ids(demo).length);
    expect(ids(demo).every((id) => id.startsWith("demo-"))).toBe(true);
    expect(demo.flatMap((s) => s.branches).every((b) => b.point?.verified !== true)).toBe(true);
    expect(readPublished(demo)).toEqual([]);
  });

  test("a multi-category business is listed once under all or either category", () => {
    expect(search()).toHaveLength(demo.length);
    for (const category of ["all", "coffee", "cafe"] as const) {
      expect(search({ query: "Kaffevagt", category })).toHaveLength(1);
    }
    expect(search({ query: "Kaffevagt", category: "pizza" })).toEqual([]);
  });

  test.each([
    ["KAFFE VAGT 42", "ballerup"],
    ["vagtstroegEt 2750", "ballerup"],
    ["kaffe pausealle", "rh"],
    ["cafe riget", "rh"],
    ["østerbro bakery", "rh"],
    ["frb pizzaria", "frederiksberg"],
    ["durum avedoere", "hvidovre"],
    ["DÜRÜM avedore", "hvidovre"],
    ["kebap tåstrup", "taastrup"],
    ["shawarma Høje-Taastrup", "taastrup"],
    ["bageri bbh", "bispebjerg"],
    ["Pitabrodristeren", "hvidovre"],
    ["kaffe og bageri", "bispebjerg"],
    ["coffee and bakery", "ballerup"],
    ["cafe og restaurant", "glostrup"],
  ])("manual search %s matches branch in %s", (query, expected) => {
    expect(search({ query }).map((row) => row.branch.area)).toContain(expected);
  });

  test.each([
    ["RH", "rh"],
    ["BBH", "bispebjerg"],
    ["FRB", "frederiksberg"],
    ["København Ø", "rh"],
    ["Kbh OE", "rh"],
    ["Kobenhavn S", "amager"],
    ["København NV", "bispebjerg"],
  ])("short forms in %s only match standalone terms", (query, area) => {
    expect(search({ query }).map((row) => row.branch.area)).toEqual([area]);
  });

  test.each(["Prøvevænget", "Proevevaenget", "Provevenget"])(
    "matches the alternate Danish spelling %s",
    (query) => {
      const shops = readPublished(catalogue({ address: "Prøvevænget 7, Herlev" }));
      expect(findPlaces(shops, { query, category: "all", area: "all" }, new Map())).toHaveLength(1);
    },
  );

  test("filters apply to one branch before choosing nearest and sorting missing points last", () => {
    const distances = new Map([
      ["demo-branch-ballerup", 5],
      ["demo-branch-rh", 0],
      ["demo-branch-herlev", 1],
    ]);
    const results = search({}, distances);
    expect(results.slice(0, 3).map((row) => row.distance)).toEqual([0, 1, undefined]);
    expect(results[0].branch.area).toBe("rh");
    const manual = search({ area: "ballerup", category: "cafe" }, distances)[0];
    expect(manual.distance).toBe(5);
    expect(manual.branch.instructions).not.toBe(results[0].branch.instructions);
    expect(manual.branch.offer).not.toBe(results[0].branch.offer);
    expect(search({ query: "2750" }, distances)[0].branch.area).toBe("ballerup");
    expect(search({ query: "2750 pausealle" }, distances)).toEqual([]);
    expect(search({ query: "2750", area: "rh" }, distances)).toEqual([]);
    expect(search({ query: "zzzzzzzz" })).toEqual([]);
    expect(search()[0].distance).toBeUndefined();
  });
});

test("map providers receive only the encoded destination or a general demo area", () => {
  const withPoint = { ...branch, point: { latitude: 55.74, longitude: 12.41, verified: true } };
  const sample = search({ area: "hvidovre" })[0].branch;
  for (const [links, place] of [
    [mapLinks(withPoint, false), branch.address],
    [mapLinks(sample, true), "Hvidovre, Danmark"],
  ] as const) {
    const destination = encodeURIComponent(place);
    expect(links).toEqual({
      "Apple Maps": "https://maps.apple.com/?q=" + destination,
      "Google Maps": "https://www.google.com/maps/search/?api=1&query=" + destination,
      OpenStreetMap: "https://www.openstreetmap.org/search?query=" + destination,
    });
  }
});

test("the demonstration QR cannot be used as a URL, credential or voucher", () => {
  const { qr } = require("./demoQr");
  const { PNG } = require("pngjs");
  const jsQR = require("../../vendor/jsQR.js");
  const { data, width, height } = PNG.sync.read(Buffer.from(qr.split(",")[1], "base64"));
  expect(jsQR(new Uint8ClampedArray(data), width, height).data).toBe("AmbuAssist DEMO - Ingen gyldig rabat");
});
