import {
  BYEN_MAP,
  BYEN_STREET_ALIASES,
  STREET_SAMPLE,
} from "../../features/destination/data/byen";
import { REGION_NORD_MAP } from "../../features/destination/data/regionNord";
import { REGION_MIDT_MAP } from "../../features/destination/data/regionMidt";
import { REGION_BYEN_MAP } from "../../features/destination/data/regionByen";
import { REGION_SYD_MAP } from "../../features/destination/data/regionSyd";
import { resolveHospitalCode } from "./resolution";
import {
  deriveAutomaticRoutingStrategy,
  getByenCategory,
  getCanonicalRoutingRows,
  getRegionalLocalitySuggestions,
  getConfidenceUx,
  matchManualLocation,
} from "./automaticRouting";
import type { Kommune } from "./types";

const municipalities = Object.keys(REGION_NORD_MAP) as Kommune[];
const AMAGER_BYDEL = "Amager (2300, 2770 og 2791)";

describe("automatic Destination routing strategy", () => {
  // Region Sjælland municipal roster and DAR codes, reviewed 2026-12-29.
  // https://www.regionsjaelland.dk/servicemenu/om-os/om-region-sjaelland/fakta-om-region-sjaelland
  // https://danmarksadresser.dk/adressedata/kodelister/kommunekodeliste
  test.each([
    ["0253", "Greve"], ["0259", "Køge"], ["0265", "Roskilde"], ["0269", "Solrød"],
    ["0306", "Odsherred"], ["0316", "Holbæk"], ["0320", "Faxe"], ["0326", "Kalundborg"],
    ["0329", "Ringsted"], ["0330", "Slagelse"], ["0336", "Stevns"], ["0340", "Sorø"],
    ["0350", "Lejre"], ["0360", "Lolland"], ["0370", "Næstved"], ["0376", "Guldborgsund"],
    ["0390", "Vordingborg"],
  ])("does not extend the clinical matrix to DAR %s (%s) after the merger", (municipalityCode, city) => {
    const address = { street: "Jagtvej", houseNumber: 119, municipalityCode, region: "Region Østdanmark" };
    expect(deriveAutomaticRoutingStrategy({ ...address, city }, STREET_SAMPLE).area).toBe("unresolved");
    for (const fields of [{ city, district: "Valby" }, { city: "Sundby", subregion: `${city} Kommune` }]) {
      expect(deriveAutomaticRoutingStrategy({
        ...fields, street: "Jagtvej", houseNumber: 119, region: "Region Østdanmark",
      }, STREET_SAMPLE).area).toBe("unresolved");
    }
    // Neither a matching street nor Amager's fallback can override an outside DAR code.
    for (const postcode of ["2200", "2300"]) {
      expect(deriveAutomaticRoutingStrategy(
        { ...address, city: "København", postcode }, STREET_SAMPLE,
      ).area).toBe("unresolved");
    }
    expect(matchManualLocation(
      `Jagtvej 119, ${city}`, STREET_SAMPLE, Object.keys(regionalMatrix) as Kommune[],
    ).area).toBe("unresolved");
  });

  test.each([
    "Jagtvej 119, 4000 Roskilde", "Jagtvej 119 4600 Køge", "Jagtvej 119 Roskilde",
    "Jagtvej 119, 4000", "Jagtvej 119 4000", "Jagtvej 119, Roskilde, DK",
    "Jagtvej 119, 2200 Roskilde", "Jagtvej 119, 4180 Frederiksberg",
    "Jagtvej 119 4000 Roskilde, Hillerød", "Jagtvej 119 4000, Valby",
    "Gammeltorv 1, 4200 Slagelse", "Hf. Musikbyen 12, 2670 Greve",
  ])("does not discard an unverified locality and return a Copenhagen match for %s", (query) => {
    expect(matchManualLocation(query, STREET_SAMPLE, Object.keys(regionalMatrix) as Kommune[],
      BYEN_STREET_ALIASES)).toMatchObject({ area: "unresolved", unverifiedArea: true });
  });

  test.each([
    { city: "København", isoCountryCode: "SE", municipalityCode: "0101" },
    { city: "Frederiksberg", postcode: "4180", region: "Region Østdanmark" },
    { city: "Roskilde", district: "Vesterbro", region: "Region Østdanmark" },
    { city: "Store Valby", postcode: "4000", region: "Region Østdanmark" },
    { city: "Nørre Lyngby", postcode: "9480" },
    { city: "Roskilde", district: "Lyngby", postcode: "4000" },
    { city: "Roskilde", subregion: "Hillerød", postcode: "4000" },
    { city: "Hillerød", subregion: "Ballerup Kommune" },
    { city: "Hillerød", postcode: "4000", region: "Region Østdanmark" },
    { city: "Lyngby", postcode: "9480" },
    { city: "Sundby", subregion: "Guldborgsund", region: "Region Østdanmark" },
    { city: "Sundby", region: "Region Sjælland" },
    { city: "Hillerød", region: "Region Sjælland" },
    { city: "København", municipalityCode: "0411" },
  ])("rejects foreign, outside or conflicting geocoder evidence %o", (evidence) => {
    expect(deriveAutomaticRoutingStrategy({
      ...evidence, street: "Jagtvej", houseNumber: 119,
    }, STREET_SAMPLE).area).toBe("unresolved");
  });

  test("explicit mapped municipalities still work under the new regional label", () => {
    expect(deriveAutomaticRoutingStrategy({
      city: "Hillerød", subregion: "Hillerød Kommune", postcode: "3400", region: "Region Østdanmark",
    }, STREET_SAMPLE)).toEqual({ area: "region", kommune: "Hillerød" });
    expect(deriveAutomaticRoutingStrategy({
      city: "Roskilde", municipalityCode: "0219", region: "Region Østdanmark",
    }, STREET_SAMPLE)).toEqual({ area: "region", kommune: "Hillerød" });
  });

  test("postal code plus a regional municipality is not proof of municipal coverage", () => {
    const available = Object.keys(regionalMatrix) as Kommune[];
    const query = "Slotsgade 10, 4000 Hillerød";
    expect(matchManualLocation(query, STREET_SAMPLE, available))
      .toMatchObject({ area: "unresolved", confirmMunicipality: true });
    expect(getRegionalLocalitySuggestions(query, available)).toEqual(["Hillerød"]);
    expect(getRegionalLocalitySuggestions("Holte Allé 10, 4000 Roskilde", available)).toEqual([]);
    expect(matchManualLocation("Hillerød", STREET_SAMPLE, available))
      .toEqual({ area: "region", kommune: "Hillerød" });
  });

  test("GPS selects Copenhagen street routing without a mode choice", () => {
    const strategy = deriveAutomaticRoutingStrategy(
      {
        street: "Frederiksberg Allé",
        houseNumber: 13,
        postcode: "1621",
        city: "København V",
      },
      STREET_SAMPLE,
    );
    expect(strategy).toMatchObject({
      area: "byen",
      route: { status: "single", officialBydel: "Vesterbro" },
    });
  });

  test("GPS alias and exact official spelling resolve through the same rule", () => {
    const official = deriveAutomaticRoutingStrategy(
      { street: "Gammel Torv", city: "København K" },
      STREET_SAMPLE,
      BYEN_STREET_ALIASES,
    );
    const legacyAlias = deriveAutomaticRoutingStrategy(
      { street: "Gammeltorv", city: "København K" },
      STREET_SAMPLE,
      BYEN_STREET_ALIASES,
    );

    expect(official).toMatchObject({
      area: "byen",
      source: "street",
      route: {
        status: "single",
        officialBydel: "Indre by",
        matchedRule: { street: "Gammel Torv" },
      },
    });
    expect(legacyAlias).toMatchObject({
      area: "byen",
      source: "street",
      route: official.area === "byen" && official.source === "street"
        ? official.route
        : {},
    });
  });

  test("manual alias lookup returns the exact canonical PDF label", () => {
    expect(
      matchManualLocation(
        "Gammeltorv",
        STREET_SAMPLE,
        municipalities,
        BYEN_STREET_ALIASES,
      ),
    ).toMatchObject({
      area: "byen",
      street: "Gammel Torv",
      route: {
        status: "single",
        officialBydel: "Indre by",
        matchedRule: { street: "Gammel Torv" },
      },
    });
  });

  test("GPS selects municipality routing outside Copenhagen", () => {
    expect(
      deriveAutomaticRoutingStrategy(
        { street: "Slotsgade", city: "Hillerød", subregion: "Hillerød" },
        STREET_SAMPLE,
      ),
    ).toEqual({ area: "region", kommune: "Hillerød" });
  });


  test("uses official DAR kommune code rather than postal town for Taastrup", () => {
    const strategy = deriveAutomaticRoutingStrategy(
      { street: "Øtoftegårdsvej", houseNumber: 4, postcode: "2630",
        city: "Taastrup", municipalityCode: "0169" },
      STREET_SAMPLE,
    );
    expect(strategy).toEqual({ area: "region", kommune: "Høje-Taastrup" });
    if (strategy.area !== "region") throw new Error("Expected region route");
    expect(resolveHospitalCode({
      area: "region", kommune: strategy.kommune,
      category: "akutmodtagelse", map: REGION_SYD_MAP,
    })).toBe("HVH");
  });

  const regionalMatrix = {
    ...REGION_NORD_MAP, ...REGION_MIDT_MAP, ...REGION_SYD_MAP, ...REGION_BYEN_MAP,
  };

  test.each([
    ["0151", "Ballerup"], ["0153", "Brøndby"], ["0157", "Gentofte"],
    ["0159", "Gladsaxe"], ["0161", "Glostrup"], ["0163", "Herlev"],
    ["0165", "Albertslund"], ["0167", "Hvidovre"], ["0169", "Høje-Taastrup"],
    ["0173", "Lyngby-Taarbæk"], ["0175", "Rødovre"], ["0183", "Ishøj"],
    ["0187", "Vallensbæk"], ["0201", "Allerød"], ["0210", "Fredensborg"],
    ["0217", "Helsingør"], ["0219", "Hillerød"], ["0223", "Hørsholm"],
    ["0250", "Frederikssund"], ["0260", "Halsnæs"], ["0270", "Gribskov"],
    ["0400", "Bornholm"],
  ] as const)("routes official DAR municipality %s to %s independently of the postal town", (municipalityCode, kommune) => {
    const route = deriveAutomaticRoutingStrategy(
      { street: "Testvej", city: "København", postcode: "2500", municipalityCode },
      STREET_SAMPLE,
    );
    expect(route).toEqual({ area: "region", kommune });
    expect(regionalMatrix[kommune]).toBeDefined();
    expect(resolveHospitalCode({
      area: "region", kommune, category: "akutmodtagelse", map: regionalMatrix,
    })).not.toBe("UNKNOWN");
  });

  test.each([
    ["0230", "Holte", "2840", "Rudersdal (Søllerød)"],
    ["0230", "Nærum", "2850", "Rudersdal (Søllerød)"],
    ["0230", "Skodsborg", "2942", "Rudersdal (Søllerød)"],
    ["0230", "Vedbæk", "2950", "Rudersdal (Søllerød)"],
    ["0230", "Birkerød", "3460", "Rudersdal (Birkerød)"],
    ["0190", "Farum", "3520", "Furesø (Farum)"],
    ["0190", "Værløse", "3500", "Furesø (Værløse)"],
    ["0240", "Smørum", "2765", "Egedal (Smørum)"],
    ["0240", "Ølstykke", "3650", "Egedal (Ølstykke, Stenløse)"],
    ["0240", "Stenløse", "3660", "Egedal (Ølstykke, Stenløse)"],
    ["0240", "Veksø", "3670", "Egedal (Ølstykke, Stenløse)"],
  ] as const)("routes split municipality %s / %s (%s)", (municipalityCode, city, postcode, kommune) => {
    expect(deriveAutomaticRoutingStrategy(
      { street: "Testvej", city, postcode, municipalityCode }, STREET_SAMPLE,
    )).toEqual({ area: "region", kommune });
    expect(resolveHospitalCode({
      area: "region", kommune, category: "akutmodtagelse", map: regionalMatrix,
    })).toBe("HEH");
  });

  test("Holte postal town does not override its official municipality boundary", () => {
    expect(deriveAutomaticRoutingStrategy(
      { street: "Testvej", city: "Holte", postcode: "2840", municipalityCode: "0173" },
      STREET_SAMPLE,
    )).toEqual({ area: "region", kommune: "Lyngby-Taarbæk" });
    expect(deriveAutomaticRoutingStrategy(
      { street: "Testvej", city: "Holte", postcode: "2840" }, STREET_SAMPLE,
    )).toEqual({ area: "unresolved", reason: "missing_area_evidence" });
    expect(deriveAutomaticRoutingStrategy(
      { street: "Testvej", city: "Holte", district: "Birkerød", municipalityCode: "0230" },
      STREET_SAMPLE,
    )).toEqual({ area: "unresolved", reason: "missing_area_evidence" });
  });

  test("manual Holte search offers explicit district choices without guessing", () => {
    const available = Object.keys(regionalMatrix) as Kommune[];
    expect(getRegionalLocalitySuggestions("Holte", available)).toEqual([
      "Rudersdal (Søllerød)", "Lyngby-Taarbæk",
    ]);
    expect(getRegionalLocalitySuggestions("2840", available)).toEqual(
      expect.arrayContaining(["Rudersdal (Søllerød)", "Lyngby-Taarbæk"]),
    );
    expect(getRegionalLocalitySuggestions("Testvej 1, 2840 Holte", available)).toEqual([
      "Rudersdal (Søllerød)", "Lyngby-Taarbæk",
    ]);
    expect(getRegionalLocalitySuggestions("Holtevej", available)).toEqual([]);
  });

  test.each([
    ["0101", "Gammel Torv", "København K", "1457", "Indre by"],
    ["0147", "Frederiksberg Allé", "Frederiksberg", "2000", "Frederiksberg (post-nr.)"],
  ] as const)("routes city municipality %s using the street table", (municipalityCode, street, city, postcode, officialBydel) => {
    expect(deriveAutomaticRoutingStrategy(
      { street, city, postcode, municipalityCode, houseNumber: 25 }, STREET_SAMPLE,
    )).toMatchObject({ area: "byen", route: { status: "single", officialBydel } });
  });

  test.each([
    ["0155", "Dragør", "2791"], ["0185", "Kastrup", "2770"],
  ] as const)("preserves approved Amager policy for DAR %s", (municipalityCode, city, postcode) => {
    expect(deriveAutomaticRoutingStrategy(
      { street: "Ikke registreret vej", city, postcode, municipalityCode }, STREET_SAMPLE,
    )).toMatchObject({ area: "byen", source: "postal_district_fallback", officialBydel: AMAGER_BYDEL });
  });

  test("does not guess municipality from 2630 Taastrup alone", () => {
    expect(deriveAutomaticRoutingStrategy(
      { street: "Øtoftegårdsvej", postcode: "2630", city: "Taastrup" },
      STREET_SAMPLE,
    )).toEqual({ area: "unresolved", reason: "missing_area_evidence" });
  });

  test("official DAR code takes priority over conflicting regional locality", () => {
    expect(deriveAutomaticRoutingStrategy(
      { street: "Testvej", city: "Hillerød", municipalityCode: "0169" },
      STREET_SAMPLE,
    )).toEqual({ area: "region", kommune: "Høje-Taastrup" });
  });

  test("unmapped or split DAR municipalities fail closed instead of guessing", () => {
    expect(deriveAutomaticRoutingStrategy(
      { street: "Testvej", city: "Hillerød", municipalityCode: "0253" },
      STREET_SAMPLE,
    )).toEqual({ area: "unresolved", reason: "missing_area_evidence" });
    expect(deriveAutomaticRoutingStrategy(
      { street: "Testvej", city: "Ukendt", municipalityCode: "0190" },
      STREET_SAMPLE,
    )).toEqual({ area: "unresolved", reason: "missing_area_evidence" });
    expect(deriveAutomaticRoutingStrategy(
      { street: "Testvej", city: "Farum", municipalityCode: "0190" },
      STREET_SAMPLE,
    )).toEqual({ area: "region", kommune: "Furesø (Farum)" });
  });

  test.each([
    [
      "2300 København S",
      {
        street: "Amagerbrogade",
        postcode: "2300",
        city: "København S",
      },
    ],
    [
      "Sundby",
      {
        street: "Amagerbrogade",
        postcode: "2300",
        city: "København S",
        district: "Sundby",
      },
    ],
    [
      "Sundbyøster",
      {
        street: "Amagerbrogade",
        postcode: "2300",
        city: "København S",
        district: "Sundbyøster",
      },
    ],
    [
      "Amagerbro",
      {
        street: "Amagerbrogade",
        postcode: "2300",
        city: "København S",
        district: "Amagerbro",
      },
    ],
    [
      "Ørestad",
      {
        street: "Ørestads Boulevard",
        postcode: "2300",
        city: "København S",
        district: "Ørestad",
      },
    ],
    [
      "Orestad",
      {
        street: "Orestads Boulevard",
        postcode: "2300",
        city: "Kobenhavn S",
        district: "Orestad",
      },
    ],
    [
      "2770 Kastrup",
      {
        street: "Kastruplundgade",
        postcode: "2770",
        city: "Kastrup",
      },
    ],
    [
      "2770 Tårnby",
      {
        street: "Tårnbyvej",
        postcode: "2770",
        city: "Kastrup",
        district: "Tårnby",
      },
    ],
    [
      "2770 Tarnby",
      {
        street: "Tarnbyvej",
        postcode: "2770",
        city: "Kastrup",
        district: "Tarnby",
      },
    ],
    [
      "2791 Dragør",
      {
        street: "Kirkevej",
        postcode: "2791",
        city: "Dragør",
      },
    ],
    [
      "2791 Dragor",
      {
        street: "Kirkevej",
        postcode: "2791",
        city: "Dragor",
      },
    ],
  ] as const)("uses the explicit Amager postal fallback for %s", (_label, address) => {
    expect(deriveAutomaticRoutingStrategy(address, STREET_SAMPLE)).toEqual({
      area: "byen",
      source: "postal_district_fallback",
      street: address.street,
      postcode: address.postcode,
      officialBydel: AMAGER_BYDEL,
    });
  });

  test("manual input selects Copenhagen routing and preserves 13A", () => {
    const match = matchManualLocation(
      "Frederiksberg Allé 13A, 1621 København V",
      STREET_SAMPLE,
      municipalities,
    );
    expect(match).toMatchObject({
      area: "byen",
      displayedHouseNumber: "13A",
      route: { status: "single", officialBydel: "Vesterbro" },
    });
  });

  test("a selected legacy range label does not invent a patient house number", () => {
    const rows = [
      {
        street: "Frederiksberg Allé (Nr. 1–13B)",
        bydel: "Vesterbro",
        from: 1,
        to: 13,
        side: "odd" as const,
      },
    ];

    expect(
      matchManualLocation(
        "Frederiksberg Allé (Nr. 1–13B)",
        rows,
        municipalities,
      ),
    ).toMatchObject({
      area: "byen",
      street: "Frederiksberg Allé",
      displayedHouseNumber: "",
      route: { status: "needs_house_number" },
    });

    expect(getCanonicalRoutingRows(rows, STREET_SAMPLE)).toBe(STREET_SAMPLE);
  });

  test.each([
    ["Vilhelm Thomsens Allé", 50],
    ["August Wimmers Vej", 14],
    ["Valbyholm", 9],
    ["Valbyholm", 17],
    ["Valby Langgade", 100],
  ] as const)("uses the Regionen matrix for %s %i, 2500 Valby", (street, houseNumber) => {
    const expected = { area: "region", kommune: "Valby" };
    expect(deriveAutomaticRoutingStrategy(
      { street, houseNumber, postcode: "2500", city: "Valby", municipalityCode: "0101" },
      STREET_SAMPLE,
    )).toEqual(expected);
    for (const address of [`${street} ${houseNumber}, 2500 Valby`, `${street} ${houseNumber} 2500 Valby`, "2500 Valby", "Valby"]) {
      expect(matchManualLocation(address, STREET_SAMPLE, ["Valby"])).toEqual(expected);
    }
    expect(resolveHospitalCode({
      area: "region", kommune: "Valby", category: "akutmodtagelse", map: REGION_SYD_MAP,
    })).toBe("HVH");
    expect(resolveHospitalCode({
      area: "region", kommune: "Valby", category: "traumecenter", map: REGION_SYD_MAP,
    })).toBe("RH");
  });

  test("neither a street name nor a conflicting municipality is treated as Valby", () => {
    expect(deriveAutomaticRoutingStrategy(
      { street: "Valbyholm", postcode: "2500", city: "Valby", municipalityCode: "0167" }, STREET_SAMPLE,
    )).toEqual({ area: "region", kommune: "Hvidovre" });
    expect(deriveAutomaticRoutingStrategy(
      { street: "Valbyholm", postcode: "2720", city: "Vanløse" }, STREET_SAMPLE,
    )).toEqual({ area: "unresolved", reason: "unknown_city_street" });
    expect(matchManualLocation("Valbyholm 13", STREET_SAMPLE, ["Valby"])).toEqual({ area: "unresolved" });
  });

  test.each([
    ["2200", "København N"], ["1621", "København V"], ["2100", "København Ø"],
    ["2450", "København SV"], ["2000", "Frederiksberg"], ["2400", "Bispebjerg"],
    ["2300", "Amager"],
  ])("recognises %s %s as Byen without overwriting house-range rules", (postcode, city) => {
    const street = [{ street: "Prøvevej", bydel: "Vesterbro", from: 1, to: 11 },
      { street: "Prøvevej", bydel: "Bispebjerg", from: 12, to: 30 }];
    expect(deriveAutomaticRoutingStrategy({ street: "Prøvevej", houseNumber: 13, postcode, city }, street))
      .toMatchObject({ area: "byen", route: { status: "single", officialBydel: "Bispebjerg" } });
    expect(matchManualLocation(`Prøvevej 13A ${postcode} ${city}`, street, ["Valby"]))
      .toMatchObject({ area: "byen", displayedHouseNumber: "13A", postcode, route: { status: "single", officialBydel: "Bispebjerg" } });
    expect(matchManualLocation(`Prøvevej, ${postcode} ${city}`, street, ["Valby"]))
      .toMatchObject({ area: "byen", displayedHouseNumber: "", route: { status: "needs_house_number" } });
  });

  test("an explicit Byen locality does not invent a hospital for an unknown street", () => {
    expect(matchManualLocation("Ukendtvej 12, 2450 København SV", STREET_SAMPLE, ["Valby"]))
      .toMatchObject({ area: "byen", postcode: "2450", route: { status: "not_found" } });
    expect(matchManualLocation("Valbyholm 13, 2720 Valby", STREET_SAMPLE, ["Valby"]))
      .toEqual({ area: "unresolved" });
    expect(deriveAutomaticRoutingStrategy(
      { street: "Valbyholm", postcode: "2720", city: "Valby", municipalityCode: "0101" },
      STREET_SAMPLE,
    )).toEqual({ area: "unresolved", reason: "missing_area_evidence" });
  });

  test("Valby Langgade in 1799 København V remains a Byen street", () => {
    expect(deriveAutomaticRoutingStrategy(
      { street: "Valby Langgade", houseNumber: 13, postcode: "1799", city: "København V", municipalityCode: "0101" },
      STREET_SAMPLE,
    )).toMatchObject({ area: "byen", route: { status: "single", officialBydel: "Vesterbro" } });
    expect(matchManualLocation("Valby Langgade 13 1799 København V", STREET_SAMPLE, ["Valby"]))
      .toMatchObject({ area: "byen", postcode: "1799", route: { status: "single", officialBydel: "Vesterbro" } });
  });

  test("manual input selects municipality routing outside Copenhagen", () => {
    expect(
      matchManualLocation(
        "Slotsgade 10, Hillerød",
        STREET_SAMPLE,
        municipalities,
      ),
    ).toEqual({ area: "region", kommune: "Hillerød" });
  });

  test("keeps missing house number and ambiguous streets unresolved", () => {
    expect(
      matchManualLocation(
        "Frederiksberg Allé",
        STREET_SAMPLE,
        municipalities,
      ),
    ).toMatchObject({
      area: "byen",
      route: { status: "needs_house_number" },
    });
    const ambiguousRows = [
      { street: "Testvej", bydel: "Valby", side: "odd" as const },
      { street: "Testvej", bydel: "Vanløse", side: "even" as const },
    ];
    expect(
      matchManualLocation("Testvej", ambiguousRows, municipalities),
    ).toMatchObject({ area: "byen", route: { status: "needs_side" } });
  });

  test("unknown Copenhagen streets fail safely instead of becoming region routes", () => {
    expect(
      deriveAutomaticRoutingStrategy(
        { street: "Ukendtvej", postcode: "2000", city: "Frederiksberg" },
        STREET_SAMPLE,
      ),
    ).toEqual({ area: "unresolved", reason: "unknown_city_street" });
    expect(
      matchManualLocation("Ukendtvej 12", STREET_SAMPLE, municipalities),
    ).toEqual({ area: "unresolved" });
  });

  test("does not apply the Amager fallback to 2450 København SV", () => {
    expect(
      deriveAutomaticRoutingStrategy(
        {
          street: "Sluseholmen",
          postcode: "2450",
          city: "København SV",
          district: "Sydhavnen",
        },
        STREET_SAMPLE,
      ),
    ).toEqual({ area: "unresolved", reason: "unknown_city_street" });
  });

  test("known street routing takes precedence over the Amager postal fallback", () => {
    expect(
      deriveAutomaticRoutingStrategy(
        {
          street: "Known Amager Street",
          houseNumber: 10,
          postcode: "2300",
          city: "København S",
        },
        [{ street: "Known Amager Street", bydel: "Christianshavn" }],
      ),
    ).toMatchObject({
      area: "byen",
      source: "street",
      route: { status: "single", officialBydel: "Christianshavn" },
    });
  });

  test("Amager fallback does not override parity ambiguity", () => {
    const rows = [
      { street: "Splitvej", bydel: "Valby", side: "odd" as const },
      { street: "Splitvej", bydel: "Vanløse", side: "even" as const },
    ];
    expect(
      deriveAutomaticRoutingStrategy(
        {
          street: "Splitvej",
          postcode: "2300",
          city: "København S",
        },
        rows,
      ),
    ).toMatchObject({
      area: "byen",
      source: "street",
      route: { status: "needs_side" },
    });
  });

  test("Amager fallback does not override unresolved street-table ambiguity", () => {
    const rows = [
      { street: "Ambiguousvej", bydel: "Valby" },
      { street: "Ambiguousvej", bydel: "Vanløse" },
    ];
    expect(
      deriveAutomaticRoutingStrategy(
        {
          street: "Ambiguousvej",
          postcode: "2300",
          city: "København S",
        },
        rows,
      ),
    ).toMatchObject({
      area: "byen",
      source: "street",
      route: { status: "still_ambiguous" },
    });
  });

  test("Amager fallback does not override a required house number", () => {
    const rows = [
      { street: "Rangevej", bydel: "Valby", from: 1, to: 49 },
      { street: "Rangevej", bydel: "Vanløse", from: 50 },
    ];
    expect(
      deriveAutomaticRoutingStrategy(
        {
          street: "Rangevej",
          postcode: "2300",
          city: "København S",
        },
        rows,
      ),
    ).toMatchObject({
      area: "byen",
      source: "street",
      route: { status: "needs_house_number" },
    });
  });

  test("postal ambiguity still requires a postal code", () => {
    const rows = [
      { street: "Postalvej", bydel: "Bispebjerg", postalCodes: ["2400"] },
      {
        street: "Postalvej",
        bydel: "Brønshøj/Husum",
        postalCodes: ["2700"],
      },
    ];
    expect(
      deriveAutomaticRoutingStrategy(
        {
          street: "Postalvej",
          city: "København S",
        },
        rows,
      ),
    ).toMatchObject({
      area: "byen",
      source: "street",
      route: { status: "needs_postal_code" },
    });
  });

  test("maps the explicit category correctly in both routing systems", () => {
    const cityCategory = getByenCategory("skadestue");
    expect(cityCategory).toBe("hospital");
    expect(
      resolveHospitalCode({
        area: "byen",
        bydel: "Vesterbro",
        category: cityCategory!,
        map: BYEN_MAP,
      }),
    ).toBe("HVH");
    expect(
      resolveHospitalCode({
        area: "region",
        kommune: "Hillerød",
        category: "akutmodtagelse",
        map: REGION_NORD_MAP,
      }),
    ).toBe("NOH");
  });

  test("changing address and category recalculates the destination", () => {
    const cityCategory = getByenCategory("skadestue")!;
    expect(
      resolveHospitalCode({
        area: "byen",
        bydel: "Vesterbro",
        category: cityCategory,
        map: BYEN_MAP,
      }),
    ).toBe("HVH");
    expect(
      resolveHospitalCode({
        area: "byen",
        bydel: "Indre by",
        category: cityCategory,
        map: BYEN_MAP,
      }),
    ).toBe("RH");
    expect(getByenCategory("kardiologi")).toBe("kardiologi");
    expect(
      resolveHospitalCode({
        area: "byen",
        bydel: "Indre by",
        category: "kardiologi",
        map: BYEN_MAP,
      }),
    ).toBe("BBH");
  });

  test.each([
    ["high", "result"],
    ["medium", "confirm"],
    ["poor", "recovery"],
  ] as const)(
    "maps %s confidence to the expected UX",
    (confidence, expected) => {
      expect(getConfidenceUx(confidence)).toBe(expected);
    },
  );
});

test.each(["Sankt Peders Stræde", "Skt. Peders Stræde"])("unverified %s never gains a district", street => {
  const unexpected = [{ street, bydel: "Bispebjerg" }];
  expect(matchManualLocation(street, unexpected, [])).toMatchObject({
    area: "byen", route: { status: "still_ambiguous" },
  });
  expect(deriveAutomaticRoutingStrategy({ street, postcode: "2300" }, unexpected).area).toBe("unresolved");
});

test("postcode recovery cannot bypass an uncovered number band", () => {
  expect(deriveAutomaticRoutingStrategy({ street: "Syntetisk testvej", postcode: "2300", houseNumber: 3 },
    [{ street: "Syntetisk testvej", bydel: "Bispebjerg", from: 6 }]).area).toBe("unresolved");
});
