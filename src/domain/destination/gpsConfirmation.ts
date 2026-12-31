import { haveforeningStreetKey, parseReverseGeocodedHouseNumber, parseStreetName } from "./address";
import { deriveAutomaticRoutingStrategy } from "./automaticRouting";
import { getStreetLookupKey, mapStreetBydelToOfficialBydel, norm, resolveStreetRoute, type StreetAliasMap } from "./routing";
import type { Kommune, RawStreetRow } from "./types";
import type { DestinationGeocodedAddress } from "../../services/destinationGeocoder.types";

export type GpsConfirmationChoice =
  | { kind: "municipality"; key: string; label: string; kommune: Kommune }
  | { kind: "manual-municipality"; key: string }
  | { kind: "street"; key: string; label: string; street: string; postcode: string; candidateIndex: number }
  | { kind: "unmapped-street"; key: string; label: string; candidateIndex: number }
  | { kind: "address"; key: string; label: string; candidateIndex: number };

function classifyCandidate(
  candidate: DestinationGeocodedAddress,
  streetRows: RawStreetRow[],
  aliases: StreetAliasMap,
) {
  const street = parseStreetName(candidate.street, candidate.formattedAddress) ?? "";
  const house = parseReverseGeocodedHouseNumber(candidate);
  const postcode = String(candidate.postalCode ?? "").trim();
  const strategy = deriveAutomaticRoutingStrategy({
    street, houseNumber: house.number, postcode,
    city: candidate.city ?? "",
    district: candidate.district ?? "",
    subregion: candidate.subregion ?? "",
    region: candidate.region ?? "",
    municipalityCode: candidate.municipalityCode,
    isoCountryCode: candidate.isoCountryCode,
  }, streetRows, aliases);
  return { street, house, postcode, strategy };
}

/** A street-only choice must never discard evidence required by a range, parity,
 * postal, garden, or unresolved rule. Even a single conditional district is
 * insufficient. Check the full canonical rule set, not just the first match. */
export function getUnconditionalStreet(
  rows: RawStreetRow[], street: string, aliases: StreetAliasMap = {},
) {
  const key = getStreetLookupKey(rows, street, aliases);
  if (haveforeningStreetKey(street) || haveforeningStreetKey(key)) return null;
  const matches = rows.filter(row => norm(row.street) === key);
  if (!matches.length || matches.some(row =>
    row.unresolvedReason || row.from !== undefined || row.to !== undefined ||
    row.side || row.postalCodes?.length || !mapStreetBydelToOfficialBydel(row.bydel)
  )) return null;
  const result = resolveStreetRoute(rows, street, "", undefined, undefined, aliases);
  return result.status === "single" && result.matchType === "exact"
    ? { key, street: result.matchedRule.street, officialBydel: result.officialBydel }
    : null;
}

/** Confirm the routing geography, not a purported patient address. Regional
 * candidates group by municipality; ordinary Byen streets by canonical street,
 * postcode and municipality. All conditional streets retain house evidence. */
export function buildGpsConfirmationChoices(
  candidates: readonly DestinationGeocodedAddress[],
  streetRows: RawStreetRow[],
  aliases: StreetAliasMap = {},
): GpsConfirmationChoice[] {
  const unique = new Map<string, GpsConfirmationChoice>();
  candidates.forEach((candidate, candidateIndex) => {
    const { street, house, postcode, strategy } = classifyCandidate(candidate, streetRows, aliases);
    if (strategy.area === "region") {
      const key = "kommune:" + norm(strategy.kommune);
      if (!unique.has(key)) unique.set(key, {
        kind: "municipality", key, label: strategy.kommune, kommune: strategy.kommune,
      });
      return;
    }
    if (strategy.area === "unresolved" && strategy.reason === "missing_area_evidence") {
      const key = "kommune:manual";
      unique.set(key, { kind: "manual-municipality", key });
      return;
    }

    const locality = [postcode, candidate.city].filter(Boolean).join(" ");
    const geography = [candidate.municipalityCode ?? "", postcode, norm(candidate.city)].join(":");
    const streetLabel = (label: string) => [label, locality].filter(Boolean).join(" · ");
    if (strategy.area === "byen" && strategy.source === "street" && strategy.route.status === "single") {
      const ordinary = getUnconditionalStreet(streetRows, street, aliases);
      if (ordinary && ordinary.officialBydel === strategy.route.officialBydel) {
        const key = ["gade", ordinary.key, geography].join(":");
        if (!unique.has(key)) unique.set(key, {
          kind: "street", key, label: streetLabel(ordinary.street), street: ordinary.street,
          postcode, candidateIndex,
        });
        return;
      }
    }
    // An unmapped street cannot become routeable by picking a house number.
    // Keep an explicit unavailable option so a nearby known street is never
    // silently selected instead.
    if (strategy.area === "unresolved" && strategy.reason === "unknown_city_street" && street) {
      const key = ["ukendt-gade", norm(street), geography].join(":");
      if (!unique.has(key)) unique.set(key, {
        kind: "unmapped-street", key, label: streetLabel(street), candidateIndex,
      });
      return;
    }
    const number = house.number === undefined ? "" : `${house.number}${house.suffix ?? ""}`;
    const key = ["adresse", candidate.municipalityCode, norm(street), number, postcode].join(":");
    const streetLine = [street, number].filter(Boolean).join(" ");
    const label = [streetLine, locality].filter(Boolean).join(", ");
    if (!unique.has(key)) unique.set(key, {
      kind: "address", key,
      label: label || candidate.formattedAddress || "Ukendt adresse",
      candidateIndex,
    });
  });
  return [...unique.values()];
}

