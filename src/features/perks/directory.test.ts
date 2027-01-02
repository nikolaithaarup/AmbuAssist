import { copenhagenDay, findPlaces, mapLinks, readPublished, isUpcoming, distinctDetailTerms, parseMapProvider, merchantLinks, type Branch, type Filters } from "./directory";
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

const release = readPublished(published, "2027-01-02", true);
const search = (filters: Partial<Filters> = {}, distances = new Map<string, number>()) =>
  findPlaces(release, { category: "all", area: "all", query: "", ...filters }, distances);

describe("approved directory", () => {
  test("contains eight distinct places and ten reviewed locations", () => {
    expect(search()).toHaveLength(8);
    expect(search().flatMap(({ matches }) => matches)).toHaveLength(10);
    expect(search({ query: "Nims", category: "coffee" })).toHaveLength(1);
    expect(search({ query: "Nims", category: "cafe" })).toHaveLength(1);
    expect(search({ query: "Nims", category: "pizza" })).toEqual([]);
  });

  test.each([
    ["Kenneths Bageri 13A", "ballerup"], ["roedovre", "roedovre"], ["RØDOVRE", "roedovre"],
    ["rodovre", "roedovre"], ["Siesta Herlev", "herlev"], ["Glostrup 102", "glostrup"],
    ["CAFÉ nims", "ballerup"], ["mcDonald's", "hvidovre"], ["Kettevej", "hvidovre"], ["Kolumbia", "roedovre"], ["Damhustorvet", "roedovre"], ["Café Nanis", "frederiksberg"], ["Finsensvej 18", "frederiksberg"],
    ["Hillerød Smørrebrød", "hilleroed"], ["hilleroed", "hilleroed"], ["Hillerod", "hilleroed"], ["smoerrebroed", "hilleroed"], ["Nordsjælland", "hilleroed"], ["Frederiksvaerksgade 63", "hilleroed"],
    ["7-Eleven", "hilleroed"], ["Dyrehavevej 29", "hilleroed"], ["Nordsjællands Hospital", "hilleroed"],
    ["kaffe og bageri", "ballerup"], ["coffee and bakery", "ballerup"],
  ])("manual search %s matches branch in %s", (query, expected) => {
    expect(search({ query }).map((row) => row.branch.area)).toContain(expected);
  });

  test.each(["Prøvevænget", "Proevevaenget", "Provevenget"])("matches Danish spelling %s", (query) => {
    const shops = readPublished(catalogue({ address: "Prøvevænget 7, Herlev" }));
    expect(findPlaces(shops, { query, category: "all", area: "all" }, new Map())).toHaveLength(1);
  });

  test("Hillerød filter returns the two approved branches and no invented distance", () => {
    const rows = search({ area: "hilleroed" });
    expect(rows.map(({ branch }) => branch.id).sort()).toEqual(["7eleven-hilleroed-hospital", "hilleroed-smoerrebroed-frederiksvaerksgade"]);
    expect(rows.every(row => row.distance === undefined)).toBe(true);
    expect(search({ query: "3400", area: "hilleroed", category: "cafe" })).toHaveLength(1);
    expect(search({ query: "Hillerød", category: "burger" })).toHaveLength(1);
    expect(search({ query: "Hillerød", area: "glostrup" })).toEqual([]);
    expect(readPublished(published, "2027-01-01", true).map(shop => shop.id)).not.toContain("hilleroed-smoerrebroed");
    expect(readPublished(published, "2027-01-01", true).map(shop => shop.id)).not.toContain("7eleven");
    expect(search({ query: "7-Eleven", area: "hilleroed", category: "coffee" })).toHaveLength(1);
    expect(search({ query: "7-Eleven", area: "herlev" })).toEqual([]);
    expect(mapLinks(rows.find(row => row.branch.id === "hilleroed-smoerrebroed-frederiksvaerksgade")!.branch)["Google Maps"]).toBe("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("Frederiksværksgade 63, 3400 Hillerød"));
  });

  test("filter before sorting branches and place missing points last", () => {
    const distances = new Map([["kenneths-ballerup", 5], ["kenneths-roedovre", 0], ["siesta-herlev", 1]]);
    const results = search({}, distances);
    expect(results.map((row) => row.distance)).toEqual([0, 1, undefined, undefined, undefined, undefined, undefined, undefined]);
    expect(results[0].branch.area).toBe("roedovre");
    expect(search({ area: "ballerup", query: "kenneths" }, distances)[0].distance).toBe(5);
    expect(search({ query: "2750 Islevbrovej" }, distances)).toEqual([]);
    expect(search({ query: "2750", area: "roedovre" }, distances)).toEqual([]);
    expect(search({ query: "RH" })).toEqual([]);
    expect(search()[0].distance).toBeUndefined();
  });

  test("Siesta is upcoming until New Year in Copenhagen, then active", () => {
    const before = copenhagenDay(new Date("2026-12-31T22:59:59Z"));
    const after = copenhagenDay(new Date("2026-12-31T23:00:00Z"));
    expect(readPublished(published, before).map(s => s.id)).not.toContain("restaurant-siesta");
    const branches = readPublished(published, before, true).find(s => s.id === "restaurant-siesta")!.branches;
    expect(branches).toHaveLength(2);
    expect(branches.every(b => isUpcoming(b, before))).toBe(true);
    expect(readPublished(published, after).find(s => s.id === "restaurant-siesta")?.branches).toHaveLength(2);
    expect(branches.every(b => !isUpcoming(b, after))).toBe(true);
  });

  test("upcoming view never lists tentative, withdrawn, unapproved or contradictory date records", () => {
    for (const fields of [
      { status: "pending" }, { status: "expired" }, { status: "withdrawn" },
      { approved: false }, { listingApproved: false }, { verified: false },
      { confirmedOn: "2027-01-01" }, { endsOn: "2026-12-30" },
    ]) {
      expect(readPublished(catalogue({ startsOn: "2027-01-01", ...fields }), "2026-12-29", true)).toEqual([]);
    }
  });

  test("claim restrictions follow each branch and distinguish firsthand observations", () => {
    const branches = release.flatMap(s => s.branches);
    expect(branches.filter(b => b.status === "confirmed")).toHaveLength(7);
    expect(branches.filter(b => b.status === "crew-experienced").map(b => b.id)).toEqual(["mcd-hvidovre-hospital"]);
    expect(branches.filter(b => b.status === "crew-reported").map(b => b.id)).toEqual(["kolumbia-damhustorvet", "nanis-frederiksberg"]);
    for (const b of branches) {
      expect(b.id).not.toMatch(/^demo-/);
      if (!["hilleroed-smoerrebroed-frederiksvaerksgade", "7eleven-hilleroed-hospital"].includes(b.id)) expect(b.hours).toBeUndefined();
      if (b.id.startsWith("siesta-")) {
        expect(b.confirmedOn).toBe("2026-12-29");
        expect(b.offer).toBe("20 % på mad og drikke");
        expect(b.restrictions).toBeUndefined();
        expect(b.startsOn).toBe("2027-01-01");
        expect(b.instructions).toBe("Vis medarbejder-ID eller kom i uniform.");
        expect(JSON.stringify(b)).not.toMatch(/qr|takeaway|afhentning|vis app/i);
      } else if (b.id.startsWith("kenneths-")) {
        expect(b.offer).toBe("10 % på hele sortimentet");
        expect(b.instructions).toBe("Vær i uniform.");
      } else if (b.id === "nims-ballerup") {
        expect(b.offer).toBe("15 % på hele sortimentet");
        expect(b.restrictions).toBe("Kun ved private køb.");
        expect(b.instructions).toBe("Vis gyldigt medarbejder-ID ved bestilling eller betaling.");
      } else if (b.id === "hilleroed-smoerrebroed-frederiksvaerksgade") {
        expect(b).toMatchObject({
          status: "confirmed", approved: true, listingApproved: true, verified: true,
          confirmedOn: "2027-01-02", area: "hilleroed",
          address: "Frederiksværksgade 63, 3400 Hillerød",
          offer: "20 % på menukortet", scope: "Menukortet.",
          instructions: "Vis gyldigt medarbejder-ID eller kom i uniform.",
          purchase: "Private køb hos forretningen.",
          hours: "Man.–fre. 08:00–14:00 · Lør. 10:00–14:00 · Søn. lukket (efter aftale).",
        });
        expect(b.point).toBeUndefined();
        expect(b.endsOn).toBeUndefined();
        expect(b.restrictions).toBeUndefined();
        expect(JSON.stringify(b)).not.toMatch(/online|levering|hele sortimentet|qr|vis app/i);
      } else if (b.id === "7eleven-hilleroed-hospital") {
        expect(b).toMatchObject({
          status: "confirmed", approved: true, listingApproved: true, verified: true,
          confirmedOn: "2027-01-02", area: "hilleroed",
          address: "Dyrehavevej 29, 3400 Hillerød", offer: "Spørg efter personalerabat",
          scope: "Kun denne butik ved Nordsjællands Hospital. Ingen fast rabatsats oplyst.",
          instructions: "Sundhedspersonale i uniform kan få rabat på udvalgte varer ved fremvisning af medarbejder-ID. Spørg personalet om de aktuelle tilbud.",
          purchase: "Køb i butikken.", hours: "Alle dage 06:00–21:00.",
        });
        expect(b.point).toBeUndefined();
        expect(b.phone).toBeUndefined();
        expect(b.endsOn).toBeUndefined();
        expect(JSON.stringify(b)).not.toMatch(/\d\s*%|online|levering|hele sortimentet|eller kom i uniform/i);
      } else if (b.id === "nanis-frederiksberg") {
        expect(b.status).toBe("crew-reported");
        expect(b.offer).toBe("Gratis kaffe");
        expect(b.address).toBe("Finsensvej 18, 2000 Frederiksberg");
        expect(b.restrictions).toBe("Typisk ved fremmøde i uniform.");
        expect(b.instructions).toBe("Oplyst af ambulancepersonale – skriftlig bekræftelse afventes. Spørg personalet inden køb.");
        expect(b.verified).toBe(false);
        expect(b.listingApproved).toBe(false);
        expect(b.confirmedOn).toBeUndefined();
        expect(b.feedbackRevision).toBeUndefined();
        expect(b.point).toBeUndefined();
      } else if (b.id === "kolumbia-damhustorvet") {
        expect(b.status).toBe("crew-reported");
        expect(b.offer).toBe("20 % rabat");
        expect(b.address).toBe("Damhustorvet 1, 2610 Rødovre");
        expect(b.instructions).toBe("Oplyst af ambulancepersonale – skriftlig bekræftelse afventes. Spørg personalet inden køb.");
        expect(b.restrictions).toBe("Oplyst ved køb i restauranten i uniform eller ved fremvisning af medarbejder-ID.");
        expect(b.verified).toBe(false);
        expect(b.listingApproved).toBe(false);
        expect(b.confirmedOn).toBeUndefined();
        expect(b.feedbackRevision).toBeUndefined();
        expect(b.point).toBeUndefined();
      } else {
        expect(b.offer).toBe("15 % rabat");
        expect(b.instructions).toBe("Erfaret af ambulancepersonale – skriftlig bekræftelse afventes. Spørg personalet inden køb.");
        expect(b.feedbackRevision).toBeUndefined();
      }
    }
  });
});

test("map providers receive only the encoded destination", () => {
  const withPoint = { ...branch, point: { latitude: 55.74, longitude: 12.41, verified: true } };
  const destination = encodeURIComponent(branch.address);
  expect(mapLinks(withPoint)).toEqual({
    "Apple Maps": "https://maps.apple.com/?q=" + destination,
    "Google Maps": "https://www.google.com/maps/search/?api=1&query=" + destination,
    OpenStreetMap: "https://www.openstreetmap.org/search?query=" + destination,
  });
});


describe("detail presentation", () => {
  test("ten published branches keep distinct scope and purchase conditions without repeating equivalent wording", () => {
    const terms = Object.fromEntries(release.flatMap(shop => shop.branches.map(b => [b.id, distinctDetailTerms(b)])));
    expect(terms).toEqual({
      "nims-ballerup": { scope: undefined, purchase: undefined },
      "kenneths-ballerup": { scope: undefined, purchase: undefined },
      "kenneths-roedovre": { scope: undefined, purchase: undefined },
      "siesta-herlev": { scope: undefined, purchase: "Køb hos restauranten." },
      "siesta-glostrup": { scope: undefined, purchase: "Køb hos restauranten." },
      "mcd-hvidovre-hospital": { scope: "Kun denne restaurant ved Hvidovre Hospital.", purchase: undefined },
      "nanis-frederiksberg": { scope: undefined, purchase: undefined },
      "hilleroed-smoerrebroed-frederiksvaerksgade": { scope: undefined, purchase: "Private køb hos forretningen." },
      "7eleven-hilleroed-hospital": { scope: "Kun denne butik ved Nordsjællands Hospital. Ingen fast rabatsats oplyst.", purchase: "Køb i butikken." },
      "kolumbia-damhustorvet": { scope: "Kun denne restaurant på Damhustorvet. Rabatomfang og øvrige vilkår er ikke bekræftet.", purchase: undefined },
    });
  });
  test("does not suppress more specific or novel conditions", () => {
    expect(distinctDetailTerms({ ...branch, offer: "15 % på hele sortimentet", scope: "Hele sortimentet undtagen tobak.", purchase: "Private køb over 100 kr.", restrictions: "Kun ved private køb." })).toEqual({
      scope: "Hele sortimentet undtagen tobak.", purchase: "Private køb over 100 kr.",
    });
  });
});


describe("branch contact and map links", () => {
  test("all official contacts belong to the selected branch, and McDonald's has no telephone link", () => {
    const expected = {"nims-ballerup":["https://cafenims.dk/","+4540540155"],"kenneths-ballerup":["https://www.kennethsbageri.dk/kontakt-os/","+4544978055"],"kenneths-roedovre":["https://www.kennethsbageri.dk/kontakt-os/","+4544240044"],"siesta-herlev":["https://restaurantsiesta.dk/siesta-herlev/kontakt/","+4553875785"],"siesta-glostrup":["https://restaurantsiesta.dk/siesta-glostrup/kontakt/","+4543453484"],"mcd-hvidovre-hospital":["https://www.mcdonalds.com/dk/da-dk/location/hvidovre/hvidovre/kettevej-3/55.html",null],"kolumbia-damhustorvet":["https://kolumbia.dk/","+4531447144"],"nanis-frederiksberg":["https://nanis.dk/","+4524762202"],"hilleroed-smoerrebroed-frederiksvaerksgade":["https://www.hilleroedsmoerrebroed.dk/menukort","+4548266613"],"7eleven-hilleroed-hospital":["https://7-eleven.dk/find-butik",null]};
    for (const shop of release) for (const b of shop.branches) {
      const [website, phone] = expected[b.id as keyof typeof expected];
      expect(merchantLinks(shop, b)).toEqual({ website, phone: phone ? "tel:" + phone : undefined });
    }
  });
  test("the explicit map selection accepts only supported provider names and no addresses", () => {
    expect(parseMapProvider("Google Maps")).toBe("Google Maps");
    expect(parseMapProvider("Apple Maps")).toBe("Apple Maps");
    expect(parseMapProvider("OpenStreetMap")).toBe("OpenStreetMap");
    for (const invalid of [null, 12, "default", "https://example.invalid", "Testgade 2"]) expect(parseMapProvider(invalid)).toBeUndefined();
  });
  test("branch contact fields reject unreviewable schemes, credentials and malformed phone numbers", () => {
    for (const invalid of [{ website: "http://example.invalid" }, { website: "https://user@example.invalid" }, { website: "javascript:alert(1)" }, { phone: "tel:+4512345678" }, { phone: "+4512345678;ext=2" }, { phone: "+4712345678" }, { phone: "12345678" }]) expect(readPublished(catalogue(invalid))).toEqual([]);
  });
  test("a missing branch phone is never inherited from another branch", () => {
    expect(merchantLinks({ website: "https://example.invalid" }, {})).toEqual({ website: "https://example.invalid", phone: undefined });
  });
});
