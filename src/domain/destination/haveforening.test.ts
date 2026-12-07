import { STREET_SAMPLE } from "../../features/destination/data/byen";
import { parseReverseGeocodedHouseNumber, parseStreetName } from "./address";
import { deriveAutomaticRoutingStrategy, matchManualLocation } from "./automaticRouting";
import { resolveStreetRoute } from "./routing";

describe("reviewed Haveforening aliases", () => {
  test.each(["Hf. Musikbyen", "Hf Musikbyen", "Haveforening Musikbyen", "Haveforeningen Musikbyen"])(
    "%s reaches the same explicit row by manual, GPS, and direct lookup",
    (street) => {
      const expected = { status: "single", officialBydel: "Kgs. Enghave (2450)" };
      expect(matchManualLocation(`${street} 12A, 2450 København SV`, STREET_SAMPLE, []))
        .toMatchObject({ area: "byen", street: "Hf. Musikbyen", displayedHouseNumber: "12A", postcode: "2450", route: expected });
      expect(deriveAutomaticRoutingStrategy({
        street, houseNumber: 12, postcode: "2450", city: "København SV", municipalityCode: "0101",
      }, STREET_SAMPLE)).toMatchObject({ area: "byen", source: "street", route: expected });
      expect(resolveStreetRoute(STREET_SAMPLE, street, "", 12, "2450")).toMatchObject(expected);
    },
  );

  test.each([
    ["Hf. Elmely", "2300", "Amager (2300, 2770 og 2791)"],
    ["Haveforeningen Mellemvejs", "2450", "Kgs. Enghave (2450)"],
  ])("%s uses its reviewed spelling match, not a postal fallback", (street, postcode, officialBydel) => {
    const expected = { status: "single", officialBydel };
    expect(matchManualLocation(`${street} 12, ${postcode} København S`, STREET_SAMPLE, []))
      .toMatchObject({ area: "byen", route: expected });
    expect(deriveAutomaticRoutingStrategy({
      street, houseNumber: 12, postcode, municipalityCode: "0101",
    }, STREET_SAMPLE)).toMatchObject({ area: "byen", source: "street", route: expected });
    expect(resolveStreetRoute([], street)).toMatchObject({ status: "not_found" });
  });

  test("a numeral in a reviewed name is not a house number or postcode", () => {
    const input = "Hf. 1907 Kongelundsvej 12B, 2300 København S";
    expect(parseStreetName(undefined, input)).toBe("Hf. 1907 Kongelundsvej");
    expect(parseStreetName(undefined, "Hf. 1907 Kongelundsvej")).toBe("Hf. 1907 Kongelundsvej");
    expect(parseStreetName(undefined, "Hf. 4. maj 12, 2100 København Ø")).toBe("Hf. 4. maj");
    expect(matchManualLocation(input, STREET_SAMPLE, [])).toMatchObject({
      area: "byen", street: "Hf. 1907 Kongelundsvej", displayedHouseNumber: "12B", postcode: "2300",
      route: { status: "single", matchType: "exact" },
    });
    expect(parseReverseGeocodedHouseNumber({
      street: "Haveforeningen 1907 Kongelundsvej", formattedAddress: input,
    })).toEqual({ number: 12, suffix: "B" });
  });

  test("unreviewed or bare names do not become garden aliases", () => {
    for (const street of ["Musikbyen", "Hf Ukendt Have"]) {
      expect(resolveStreetRoute(STREET_SAMPLE, street)).toMatchObject({ status: "not_found" });
      expect(deriveAutomaticRoutingStrategy({
        street, postcode: "2450", municipalityCode: "0101",
      }, STREET_SAMPLE)).toMatchObject({ area: "unresolved", reason: "unknown_city_street" });
    }
  });

  test("unknown named gardens do not inherit broad Amager routing", () => {
    expect(deriveAutomaticRoutingStrategy({
      street: "Haveforeningen Ukendt Have", postcode: "2300", municipalityCode: "0101",
    }, STREET_SAMPLE)).toMatchObject({ area: "unresolved", reason: "unknown_city_street" });
    expect(deriveAutomaticRoutingStrategy({
      street: "Ukendt Vej", postcode: "2300", municipalityCode: "0101",
    }, STREET_SAMPLE)).toMatchObject({ area: "byen", source: "postal_district_fallback" });
  });

  test("a prefix alias does not guess an answer for an unresolved garden", () => {
    expect(matchManualLocation("Haveforeningen Aldersro 12, 2100 København Ø", STREET_SAMPLE, []))
      .toMatchObject({ area: "byen", route: { status: "still_ambiguous" } });
    expect(deriveAutomaticRoutingStrategy({
      street: "Hf Aldersro", houseNumber: 12, postcode: "2100", municipalityCode: "0101",
    }, STREET_SAMPLE)).toMatchObject({ area: "byen", source: "street", route: { status: "still_ambiguous" } });
  });

  test("an actual matching name and an explicit alias take precedence", () => {
    const rows = [
      { street: "Hf. Musikbyen", bydel: "Kgs. Enghave" },
      { street: "Hf Musikbyen", bydel: "Bispebjerg" },
      { street: "Other", bydel: "Indre By" },
    ];
    expect(resolveStreetRoute(rows, "Hf Musikbyen")).toMatchObject({ officialBydel: "Bispebjerg" });
    expect(resolveStreetRoute(rows, "Hf Musikbyen", "", undefined, undefined, { "hf musikbyen": "other" }))
      .toMatchObject({ officialBydel: "Indre by" });
  });
});
