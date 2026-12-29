import { parseReverseGeocodedHouseNumber, parseStreetName } from "./address";
import { deriveAutomaticRoutingStrategy } from "./automaticRouting";
import { norm, type StreetAliasMap } from "./routing";
import type { Kommune, RawStreetRow } from "./types";
import type { DestinationGeocodedAddress } from "../../services/destinationGeocoder.types";

export type GpsConfirmationChoice =
  | { kind: "municipality"; key: string; label: string; kommune: Kommune }
  | { kind: "manual-municipality"; key: string }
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

/** A municipality choice is not confirmation of a patient address. In Byen,
 * confirm the actual house number so that parity and range rules can use it. */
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

    const number = house.number === undefined ? "" : `${house.number}${house.suffix ?? ""}`;
    const key = ["adresse", candidate.municipalityCode, norm(street), number, postcode].join(":");
    const streetLine = [street, number].filter(Boolean).join(" ");
    const locality = [postcode, candidate.city].filter(Boolean).join(" ");
    const label = [streetLine, locality].filter(Boolean).join(", ");
    if (!unique.has(key)) unique.set(key, {
      kind: "address", key,
      label: label || candidate.formattedAddress || "Ukendt adresse",
      candidateIndex,
    });
  });
  return [...unique.values()];
}

