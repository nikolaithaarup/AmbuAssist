import { parseHouseNumber, parseStreetName } from "./address";
import {
  mapByenGeocodeToOfficialBydel,
  mapRegionCityToKommune,
  norm,
  resolveStreetRoute,
  type StreetAliasMap,
  type StreetRouteResult,
} from "./routing";
import type {
  Bydel,
  Kommune,
  RawStreetRow,
} from "./types";
import {
  getCategoryForArea,
  type DestinationCategoryIntent,
} from "./categoryRouting";

export type AutomaticRoutingStrategy =
  | {
      area: "byen";
      source: "street";
      street: string;
      route: StreetRouteResult;
    }
  | {
      area: "byen";
      source: "postal_district_fallback";
      street: string;
      postcode: AmagerFallbackPostcode;
      officialBydel: Bydel;
    }
  | { area: "region"; kommune: Kommune }
  | {
      area: "unresolved";
      reason:
        | "missing_street"
        | "unknown_city_street"
        | "missing_area_evidence";
    };

const AMAGER_FALLBACK_POSTCODES = ["2300", "2770", "2791"] as const;
type AmagerFallbackPostcode = (typeof AMAGER_FALLBACK_POSTCODES)[number];

// Follow-up: 2450 København SV is intentionally excluded until its desired
// postal fallback policy has been confirmed independently.
function isAmagerFallbackPostcode(
  postcode?: string,
): postcode is AmagerFallbackPostcode {
  return AMAGER_FALLBACK_POSTCODES.includes(
    String(postcode ?? "").trim() as AmagerFallbackPostcode,
  );
}


/** Official DAR municipality codes for directly mapped Region Hovedstaden areas.
 * Split-by-locality and Byen municipalities are deliberately excluded.
 * Source: Danmarks Adressers kommunekodeliste.
 */
const DAR_REGION_KOMMUNER: Readonly<Record<string, Kommune>> = {
  "0151": "Ballerup",
  "0153": "Brøndby",
  "0155": "Dragør",
  "0157": "Gentofte",
  "0159": "Gladsaxe",
  "0161": "Glostrup",
  "0163": "Herlev",
  "0165": "Albertslund",
  "0167": "Hvidovre",
  "0169": "Høje-Taastrup",
  "0173": "Lyngby-Taarbæk",
  "0175": "Rødovre",
  "0183": "Ishøj",
  "0185": "Tårnby",
  "0187": "Vallensbæk",
  "0201": "Allerød",
  "0210": "Fredensborg",
  "0217": "Helsingør",
  "0219": "Hillerød",
  "0223": "Hørsholm",
  "0250": "Frederikssund",
  "0260": "Halsnæs",
  "0270": "Gribskov",
};

function matchDarRegionMunicipality(
  municipalityCode: string,
  city?: string,
  district?: string,
  subregion?: string,
): Kommune | "" {
  const direct = DAR_REGION_KOMMUNER[municipalityCode];
  if (direct) return direct;

  // These municipalities have different clinical matrix rows by locality.
  // Municipality code alone must never guess which subarea applies.
  if (!["0190", "0230", "0240"].includes(municipalityCode)) return "";
  const local = mapRegionCityToKommune(
    [city, district, subregion].filter(Boolean).join(" "),
  );
  if (municipalityCode === "0190" && /^Furesø \(/u.test(local)) return local;
  if (municipalityCode === "0230" && /^Rudersdal \(/u.test(local)) return local;
  if (municipalityCode === "0240" && /^Egedal \(/u.test(local)) return local;
  return "";
}

export type AddressRoutingEvidence = {
  street?: string;
  postcode?: string;
  city?: string;
  district?: string;
  subregion?: string;
  region?: string;
  municipalityCode?: string | null;
  houseNumber?: number;
};

function hasCopenhagenEvidence(address: AddressRoutingEvidence) {
  if (mapByenGeocodeToOfficialBydel(address)) return true;
  const locality = norm(
    [address.city, address.district, address.subregion, address.region]
      .filter(Boolean)
      .join(" "),
  );
  return (
    locality.includes("københavn") ||
    locality.includes("kobenhavn") ||
    locality.includes("frederiksberg")
  );
}

export function deriveAutomaticRoutingStrategy(
  address: AddressRoutingEvidence,
  streetRows: RawStreetRow[],
  streetAliases: StreetAliasMap = {},
): AutomaticRoutingStrategy {
  const street = String(address.street ?? "").trim();
  const isCopenhagenAddress = hasCopenhagenEvidence(address);

  if (isCopenhagenAddress) {
    if (!street) return { area: "unresolved", reason: "missing_street" };
    const route = resolveStreetRoute(
      streetRows,
      street,
      "",
      address.houseNumber,
      address.postcode,
      streetAliases,
    );
    if (route.status === "not_found") {
      if (isAmagerFallbackPostcode(address.postcode)) {
        const postcode = String(
          address.postcode,
        ).trim() as AmagerFallbackPostcode;
        const officialBydel = mapByenGeocodeToOfficialBydel({ postcode });
        if (officialBydel === "Amager (2300, 2770 og 2791)") {
          return {
            area: "byen",
            source: "postal_district_fallback",
            street,
            postcode,
            officialBydel,
          };
        }
      }
      return { area: "unresolved", reason: "unknown_city_street" };
    }
    return { area: "byen", source: "street", street, route };
  }

  if (address.municipalityCode) {
    const municipality = matchDarRegionMunicipality(
      address.municipalityCode,
      address.city,
      address.district,
      address.subregion,
    );
    if (municipality) return { area: "region", kommune: municipality };
    // Unknown official municipality or a split municipality with insufficient
    // locality evidence must never be silently overridden by post-town text.
    return { area: "unresolved", reason: "missing_area_evidence" };
  }

  const candidates = [
    address.city,
    address.district,
    address.subregion,
    address.region,
  ].filter(Boolean) as string[];
  for (const candidate of candidates) {
    const kommune = mapRegionCityToKommune(
      candidate,
      address.subregion ?? address.region,
    );
    if (kommune) return { area: "region", kommune };
  }

  return { area: "unresolved", reason: "missing_area_evidence" };
}

export type ManualLocationMatch =
  | {
      area: "byen";
      street: string;
      displayedHouseNumber: string;
      postcode?: string;
      route: StreetRouteResult;
    }
  | { area: "region"; kommune: Kommune }
  | { area: "unresolved" };

export function getCanonicalStreetLabel(value: string) {
  return value
    .replace(/\s*\([^)]*\bnr\.?[^)]*\)\s*$/iu, "")
    .trim();
}

/**
 * Supplemental street entries reported and confirmed by the app maintainer
 * on 2026-12-03. Kept separate from the official PDF transcription ledger.
 * Use the existing Valby matrix, not a hard-coded hospital destination.
 */
const REPORTED_BYEN_STREET_ROWS: readonly RawStreetRow[] = [
  { street: "Vilhelm Thomsens Allé", bydel: "Valby", postalCodes: ["2500"] },
  { street: "August Wimmers Vej", bydel: "Valby", postalCodes: ["2500"] },
];

export function getCanonicalRoutingRows(
  rows: RawStreetRow[],
  canonicalFallback: RawStreetRow[],
) {
  const containsLegacyRangeLabels = rows.some(
    (row) => getCanonicalStreetLabel(row.street) !== row.street.trim(),
  );
  const base = containsLegacyRangeLabels ? canonicalFallback : rows;
  // A published rule always wins, including explicit ranges and ambiguities.
  const existing = new Set(base.map((row) => norm(row.street)));
  const additions = REPORTED_BYEN_STREET_ROWS.filter(
    (row) => !existing.has(norm(row.street)),
  );
  return additions.length ? [...base, ...additions] : base;
}

export function matchManualLocation(
  input: string,
  streetRows: RawStreetRow[],
  municipalities: readonly Kommune[],
  streetAliases: StreetAliasMap = {},
): ManualLocationMatch {
  const parsedStreet = parseStreetName(undefined, input) ?? input;
  const postcode = input.match(/\b\d{4}\b/)?.[0];
  const normalizedInput = norm(input);
  const kommune = municipalities.find(
    (candidate) =>
      normalizedInput === norm(candidate) ||
      normalizedInput.includes(norm(candidate)),
  );
  const hasExplicitCopenhagenEvidence = hasCopenhagenEvidence({
    postcode,
    city: input,
  });
  if (kommune && !hasExplicitCopenhagenEvidence) {
    return { area: "region", kommune };
  }

  const parsedStreetKey = norm(parsedStreet);
  const canonicalStreetKey =
    streetAliases[normalizedInput] ??
    streetAliases[parsedStreetKey] ??
    parsedStreetKey;
  const streetRow = streetRows.find(
    (row) => norm(row.street) === canonicalStreetKey,
  );
  if (streetRow) {
    const street = getCanonicalStreetLabel(streetRow.street);
    // Street labels may contain routing ranges such as "(Nr. 1–13B)".
    // Those numbers describe the rule, not the patient's house number.
    const parsedHouse = parseHouseNumber(input.replace(/\([^)]*\)/g, ""));
    const displayedHouseNumber = parsedHouse.number
      ? String(parsedHouse.number) + (parsedHouse.suffix ?? "")
      : "";
    return {
      area: "byen",
      street,
      displayedHouseNumber,
      postcode,
      route: resolveStreetRoute(
        streetRows,
        street,
        "",
        parsedHouse.number,
        postcode,
        streetAliases,
      ),
    };
  }

  return kommune ? { area: "region", kommune } : { area: "unresolved" };
}

export function getByenCategory(category: DestinationCategoryIntent) {
  const mapped = getCategoryForArea(category, "byen");
  return mapped.available ? mapped.category : null;
}

export function getConfidenceUx(confidence?: "high" | "medium" | "poor") {
  if (confidence === "high") return "result" as const;
  if (confidence === "medium") return "confirm" as const;
  return "recovery" as const;
}
