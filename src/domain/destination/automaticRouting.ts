import { haveforeningStreetKey, parseHouseNumber, parseStreetName } from "./address";
import {
  getStreetLookupKey,
  isWithheldStreet,
  conflictsWithByenPostcode,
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
  "0400": "Bornholm",
};

/**
 * Locality names used by DAR/postal towns within municipalities whose visitation
 * matrix is still split by former municipality. Never apply these aliases
 * without the matching official municipality code, and never resolve conflicting
 * locality evidence by choosing the first match.
 *
 * Sources:
 * https://danmarksadresser.dk/adressedata/kodelister/kommunekodeliste
 * https://rudersdal.dk/om-kommunen/fakta-og-organisering/rudersdal-kommunes-historie-raadhus-og-byvaaben
 * https://www.egedalkommune.dk/om-kommunen/fakta/kommunearkiv
 * https://trap.lex.dk/1970-2007_i_Egedal_Kommune
 */
const SPLIT_MUNICIPALITY_LOCALITIES: Readonly<Record<string, readonly {
  kommune: Kommune;
  names: readonly string[];
}[]>> = {
  "0190": [
    { kommune: "Furesø (Farum)", names: ["Farum"] },
    { kommune: "Furesø (Værløse)", names: ["Værløse", "Vaerloese", "Varlose"] },
  ],
  "0230": [
    { kommune: "Rudersdal (Birkerød)", names: ["Birkerød", "Birkeroed", "Bistrup", "Kajerød"] },
    { kommune: "Rudersdal (Søllerød)", names: ["Søllerød", "Soelleroed", "Sollerod", "Holte", "Gammel Holte", "Øverød", "Nærum", "Naerum", "Vedbæk", "Vedbaek", "Skodsborg", "Trørød"] },
  ],
  "0240": [
    { kommune: "Egedal (Smørum)", names: ["Smørum", "Smorum", "Ledøje", "Ledøje-Smørum"] },
    { kommune: "Egedal (Ølstykke, Stenløse)", names: ["Ølstykke", "Olstykke", "Stenløse", "Stenlose", "Veksø", "Ganløse", "Slagslunde", "Søsum"] },
  ],
};

function matchDarRegionMunicipality(
  municipalityCode: string,
  city?: string,
  district?: string,
  subregion?: string,
): Kommune | "" {
  const direct = DAR_REGION_KOMMUNER[municipalityCode];
  if (direct) return direct;

  const localityKeys = new Set([city, district, subregion].filter(Boolean).map(norm));
  const matches = (SPLIT_MUNICIPALITY_LOCALITIES[municipalityCode] ?? []).filter(
    ({ kommune, names }) => [kommune, ...names].some((name) => localityKeys.has(norm(name))),
  );
  return matches.length === 1 ? matches[0].kommune : "";
}

/** Suggestions, not an automatic route: postal towns can cross boundaries. */
export function getRegionalLocalitySuggestions(
  input: string,
  municipalities: readonly Kommune[],
): Kommune[] {
  // Do not suggest municipalities from a street name when an explicit
  // postcode or locality is present, for example "Holte Allé 2, 4000 Roskilde".
  const postalTown = /(?:^|[\s,])(\d{4})\s+([\p{L}][\p{L} .’'-]*)$/u.exec(input.trim());
  const key = norm(postalTown?.[2] ?? input.split(",").pop());
  const exact = postalTown && municipalities.find((candidate) => norm(candidate) === key);
  if (exact) return [exact];
  const tokens = key.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!tokens.length) return [];
  const matches = Object.values(SPLIT_MUNICIPALITY_LOCALITIES).flat()
    .filter(({ names }) => names.some((name) => {
      const nameKey = norm(name);
      return key === nameKey || (nameKey.length >= 4 && tokens.includes(nameKey));
    }))
    .map(({ kommune }) => kommune);
  // 2840 Holte includes parts of Lyngby-Taarbæk. Offer it as a choice, not
  // a guessed route; GPS with DAR code will select the correct municipality.
  if (tokens.includes("holte") || tokens.includes("2840")) matches.push("Lyngby-Taarbæk");
  if (tokens.includes("holte") || tokens.includes("2840")) matches.push("Rudersdal (Søllerød)");
  return [...new Set(matches)].filter((kommune) => municipalities.includes(kommune));
}

export type AddressRoutingEvidence = {
  street?: string;
  postcode?: string;
  city?: string;
  district?: string;
  subregion?: string;
  region?: string;
  municipalityCode?: string | null;
  isoCountryCode?: string | null;
  houseNumber?: number;
};

const BYEN_LOCALITIES = new Set([
  "bispebjerg", "nørrebro", "indre nørrebro", "ydre nørrebro", "østerbro",
  "indre østerbro", "ydre østerbro", "vesterbro", "indre by", "vanløse",
  "brønshøj", "husum", "brønshøj husum", "christianshavn", "frederiksberg c",
]);

function isByenLocality(value?: string) {
  const locality = norm(value).replace(/[.]+$/u, "");
  return BYEN_LOCALITIES.has(locality) ||
    /^(?:københavn|kobenhavn|koebenhavn)(?: (?:k|n|nv|ø|o|oe|v|s|sv))?$/u.test(locality) ||
    /^frederiksberg(?: c)?$/u.test(locality);
}

// A native geocoder may report only the merged region and text fields.
// Reject explicit former Region Sjælland municipal evidence before considering
// an overlapping district or post town. Never infer a route from this list.
// https://www.regionsjaelland.dk/servicemenu/om-os/om-region-sjaelland/fakta-om-region-sjaelland
const ZEALAND_MUNICIPALITIES = new Set([
  "faxe", "greve", "guldborgsund", "holbæk", "kalundborg", "køge", "lejre",
  "lolland", "næstved", "odsherred", "ringsted", "roskilde", "slagelse",
  "solrød", "sorø", "stevns", "vordingborg",
]);

function isZealandMunicipality(value?: string | null) {
  const name = norm(value).replace(/ (?:kommune|municipality)$/u, "");
  return ZEALAND_MUNICIPALITIES.has(name);
}

// Only the existing Region H municipalities have routing data. An administrative
// merger or a shared street name is not evidence that the tables apply.
export function outsideVisitationScope(address: {
  city?: string | null;
  subregion?: string | null;
  municipalityCode?: string | null;
  isoCountryCode?: string | null;
  region?: string | null;
}) {
  const country = norm(address.isoCountryCode);
  if (country && country !== "dk") return true;
  const code = String(address.municipalityCode ?? "").trim();
  if (code) {
    return code !== "0101" && code !== "0147" &&
      !Object.prototype.hasOwnProperty.call(DAR_REGION_KOMMUNER, code) &&
      !Object.prototype.hasOwnProperty.call(SPLIT_MUNICIPALITY_LOCALITIES, code);
  }
  if (isZealandMunicipality(address.city) || isZealandMunicipality(address.subregion)) return true;
  // Native geocoders can provide the pre-merger region without a DAR code.
  return /^(?:region )?(?:sjælland|sjaelland|zealand|syddanmark|midtjylland|nordjylland)(?: region)?$/u.test(norm(address.region));
}

function hasCopenhagenEvidence(address: AddressRoutingEvidence) {
  if (mapByenGeocodeToOfficialBydel(address)) return true;
  return [address.city, address.district, address.subregion].some(isByenLocality);
}

// A district name may recur across Denmark. Do not ignore a different city.
function conflictsWithByenLocality(city?: string, postcode?: string) {
  return !!city && !hasCopenhagenEvidence({ city }) &&
    !(norm(city) === "kastrup" && postcode === "2770");
}

/** Operational visitation areas are not identical to the legal municipalities.
 * An explicit Valby locality uses the Regionen row, while an authoritative
 * DAR code for a different municipality still takes priority over post-town text. */
function hasConflictingValbyPostcode(address: AddressRoutingEvidence) {
  const postcode = String(address.postcode ?? "").trim();
  return norm(address.city) === "valby" && !!postcode && postcode !== "2500";
}

function isRegionalValby(address: AddressRoutingEvidence, municipalityCode: string) {
  if (municipalityCode && municipalityCode !== "0101") return false;
  const postcode = String(address.postcode ?? "").trim();
  if (postcode && postcode !== "2500") return false;
  const city = norm(address.city);
  const district = norm(address.district);
  return city === "valby" || (postcode === "2500" && district === "valby") ||
    (postcode === "2500" && !city && !district);
}

export function deriveAutomaticRoutingStrategy(
  address: AddressRoutingEvidence,
  streetRows: RawStreetRow[],
  streetAliases: StreetAliasMap = {},
): AutomaticRoutingStrategy {
  const street = String(address.street ?? "").trim();
  const municipalityCode = String(address.municipalityCode ?? "").trim();
  if (isWithheldStreet(street)) {
    return { area: "unresolved", reason: "unknown_city_street" };
  }
  if (outsideVisitationScope(address)) {
    return { area: "unresolved", reason: "missing_area_evidence" };
  }
  if ((!municipalityCode || municipalityCode === "0101") && hasConflictingValbyPostcode(address)) {
    return { area: "unresolved", reason: "missing_area_evidence" };
  }
  if (isRegionalValby(address, municipalityCode)) return { area: "region", kommune: "Valby" };
  const isCityMunicipality = municipalityCode === "0101" || municipalityCode === "0147";
  // Preserve the deliberately approved Byen/Amager policy for Dragør and Tårnby.
  const isAmagerMunicipality = municipalityCode === "0155" || municipalityCode === "0185";
  const isCopenhagenAddress = municipalityCode
    ? isCityMunicipality || (isAmagerMunicipality && hasCopenhagenEvidence(address))
    : hasCopenhagenEvidence(address);

  if (isCopenhagenAddress) {
    if (!municipalityCode && (conflictsWithByenPostcode(address.postcode) ||
        conflictsWithByenLocality(address.city, address.postcode))) {
      return { area: "unresolved", reason: "missing_area_evidence" };
    }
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
      const knownKey = getStreetLookupKey(streetRows, street, streetAliases);
      if (streetRows.some(row => norm(row.street) === knownKey)) {
        return { area: "unresolved", reason: "unknown_city_street" };
      }
      // An explicitly named garden must match a reviewed row, not just Amager.
      if (!haveforeningStreetKey(street) && isAmagerFallbackPostcode(address.postcode)) {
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

  if (municipalityCode) {
    const municipality = matchDarRegionMunicipality(
      municipalityCode,
      address.city,
      address.district,
      address.subregion,
    );
    if (municipality) return { area: "region", kommune: municipality };
    // Unknown official municipality or a split municipality with insufficient
    // locality evidence must never be silently overridden by post-town text.
    return { area: "unresolved", reason: "missing_area_evidence" };
  }

  // A district can recur in a different town. With no DAR code, do not use
  // a district to override a supplied city, or treat a region as a municipality.
  const locality = mapRegionCityToKommune(address.city || address.district);
  const municipality = mapRegionCityToKommune(address.subregion);
  if (municipality && locality && municipality !== locality) {
    return { area: "unresolved", reason: "missing_area_evidence" };
  }
  // With only the merged region or a non-unique town name, require a
  // municipality as well. A postcode cannot prove a municipal boundary.
  if (!municipality && (norm(address.region) === "region østdanmark" ||
      norm(address.city || address.district) === "lyngby")) {
    return { area: "unresolved", reason: "missing_area_evidence" };
  }
  const kommune = municipality || locality;
  if (kommune) return { area: "region", kommune };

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
  | { area: "unresolved"; unverifiedArea?: true; confirmMunicipality?: true };

export function getCanonicalStreetLabel(value: string) {
  return value
    .replace(/\s*\([^)]*\bnr\.?[^)]*\)\s*$/iu, "")
    .trim();
}

export function getCanonicalRoutingRows(
  rows: RawStreetRow[],
  canonicalFallback: RawStreetRow[],
) {
  return rows.some((row) => getCanonicalStreetLabel(row.street) !== row.street.trim())
    ? canonicalFallback : rows;
}

export function matchManualLocation(
  input: string,
  streetRows: RawStreetRow[],
  municipalities: readonly Kommune[],
  streetAliases: StreetAliasMap = {},
): ManualLocationMatch {
  const query = input.trim();
  const normalizedInput = norm(query);
  const selectedMunicipality = municipalities.find((candidate) => normalizedInput === norm(candidate));
  if (selectedMunicipality) return { area: "region", kommune: selectedMunicipality };

  // Read only a trailing postal code/locality as location evidence; a house
  // number, a street named after a municipality, or a mid-string code is not it.
  const gardenKey = haveforeningStreetKey(query) && getStreetLookupKey(streetRows, query, streetAliases);
  const exactGarden = gardenKey && streetRows.some((row) => norm(row.street) === gardenKey);
  const postalSuffix = exactGarden ? null : /(?:^|[\s,])(\d{4})(?:\s+([\p{L}][\p{L} .’'-]*))?$/u.exec(query);
  const postcode = postalSuffix?.[1];
  const locality = postalSuffix ? postalSuffix[2] ?? "" : (query.split(",")[1]?.trim() ?? "");
  const addressPart = postalSuffix
    ? query.slice(0, postalSuffix.index).replace(/[\s,]+$/u, "")
    : query.split(",")[0].trim();
  const parsedStreet = parseStreetName(undefined, addressPart) ?? addressPart;
  if (isWithheldStreet(parsedStreet)) {
    return { area: "byen", street: parsedStreet, displayedHouseNumber: "", postcode,
      route: { status: "still_ambiguous", message: "Street mapping is awaiting verification." } };
  }
  const exactMunicipality = municipalities.find((candidate) => norm(locality) === norm(candidate));
  const evidence = { city: locality, postcode };
  if (hasConflictingValbyPostcode(evidence)) return { area: "unresolved" };
  const inByen = hasCopenhagenEvidence(evidence);

  // Reject unparsed location text before any municipality or Valby shortcut.
  const remainder = addressPart.slice(parsedStreet.length).trim();
  if (addressPart.includes(",") || query.split(",").length > 2 ||
      (remainder && !/^[1-9]\d{0,3}\s*[a-zæøå]?$/iu.test(remainder))) {
    return { area: "unresolved", unverifiedArea: true };
  }
  if (locality && isRegionalValby(evidence, "") && municipalities.includes("Valby")) {
    return { area: "region", kommune: "Valby" };
  }
  if (exactMunicipality && !inByen) {
    // Postal districts cross administrative boundaries. The regional matrix
    // has no postcode validation. Require an explicit municipality selection.
    return postcode ? { area: "unresolved", unverifiedArea: true, confirmMunicipality: true }
      : { area: "region", kommune: exactMunicipality };
  }
  // parseStreetName deliberately discards free text after a house number.
  // Never let that turn "Jagtvej 1, 4000 Roskilde" or "Jagtvej 1 Roskilde"
  // into a Copenhagen lookup. A known postcode alone cannot erase a locality.
  if (conflictsWithByenPostcode(postcode) || conflictsWithByenLocality(locality, postcode)) {
    return { area: "unresolved", unverifiedArea: true };
  }
  const canonicalStreetKey =
    (Object.prototype.hasOwnProperty.call(streetAliases, normalizedInput)
      ? streetAliases[normalizedInput]
      : undefined) ??
    getStreetLookupKey(streetRows, parsedStreet, streetAliases);
  const streetRow = streetRows.find(
    (row) => norm(row.street) === canonicalStreetKey,
  );
  if (streetRow) {
    const street = getCanonicalStreetLabel(streetRow.street);
    // Street labels may contain routing ranges such as "(Nr. 1–13B)".
    // Those numbers describe the rule, not the patient's house number.
    const parsedHouse = parseHouseNumber(addressPart.replace(/\([^)]*\)/g, ""));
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

  if (inByen && parsedStreet) {
    // Byen can be known even when its authoritative street table has no match.
    // Keep the address editable rather than substituting a broad district route.
    const parsedHouse = parseHouseNumber(addressPart.replace(/\([^)]*\)/g, ""));
    return {
      area: "byen",
      street: parsedStreet,
      displayedHouseNumber: parsedHouse.number ? `${parsedHouse.number}${parsedHouse.suffix ?? ""}` : "",
      postcode,
      route: { status: "not_found", message: "Street was not found in the routing table." },
    };
  }
  return { area: "unresolved" };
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
