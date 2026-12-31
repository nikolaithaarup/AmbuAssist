import type {
  Bydel,
  HospitalCode,
  Kommune,
  KommuneByen,
  KommuneMidt,
  KommuneNord,
  KommuneSyd,
  RawStreetRow,
  StreetSide,
} from "./types";
import { haveforeningStreetKey, normalizeStreetName } from "./address";

export function norm(s?: string | null) {
  return normalizeStreetName(s);
}

export type StreetAliasMap = Readonly<Record<string, string>>;

/** Preserve exact keys and configured aliases; only expand known Hf. names. */
export function getStreetLookupKey(
  rows: RawStreetRow[],
  street: string,
  aliases: StreetAliasMap = {},
): string {
  const requestedKey = norm(street);
  if (Object.prototype.hasOwnProperty.call(aliases, requestedKey)) return aliases[requestedKey];
  const gardenKey = haveforeningStreetKey(street);
  if (!gardenKey || rows.some((row) => norm(row.street) === requestedKey)) return requestedKey;
  if (Object.prototype.hasOwnProperty.call(aliases, gardenKey)) return aliases[gardenKey];
  if (rows.some((row) => norm(row.street) === gardenKey)) return gardenKey;

  // Byen pp. 22–23 were visually checked. Allow these two printed names
  // to reference their existing historical spellings until the ledger is
  // reconciled. This does not add a rule if the target is missing.
  const reviewedSpelling =
    gardenKey === "hf. elmely" ? "hf. elmelv" :
    gardenKey === "hf. mellemvejs" ? "hf. mellemvej" :
    undefined;
  return reviewedSpelling && rows.some((row) => norm(row.street) === reviewedSpelling)
    ? reviewedSpelling
    : requestedKey;
}

export type StreetRouteResult =
  | {
      status: "single";
      officialBydel: Bydel;
      message: "";
      matchType: "exact" | "range" | "postal";
      matchedRule: RawStreetRow;
    }
  | { status: "needs_side" | "needs_house_number" | "needs_postal_code" | "still_ambiguous" | "not_found"; message: string };

// A rejection guard only. Central Copenhagen and Frederiksberg include
// street-specific 1xxx postcodes (e.g. 1621, 1799). Outside those, use the
// existing Byen postcode evidence. Never infer a municipality from a postcode.
export function conflictsWithByenPostcode(postcode?: string): boolean {
  const code = String(postcode ?? "").trim();
  return !!code && !/^1\d{3}$/u.test(code) && !mapByenGeocodeToOfficialBydel({ postcode: code });
}

// No reviewed street mapping is available for this spelling or its short forms.
// Do not let a remote row, alias, or broad postcode supply one.
export function isWithheldStreet(street: string) {
  return /^(?:sankt|skt?\.?)\s+peders\s+str(?:æ|ae)de$/u.test(norm(street));
}

export function resolveStreetRoute(
  rows: RawStreetRow[],
  street: string,
  side: StreetSide | "" = "",
  houseNumber?: number,
  postalCode?: string,
  aliases: StreetAliasMap = {},
): StreetRouteResult {
  if (isWithheldStreet(street)) {
    return { status: "still_ambiguous", message: "Street mapping is awaiting verification." };
  }
  if (houseNumber !== undefined &&
      (!Number.isSafeInteger(houseNumber) || houseNumber < 1 || houseNumber > 9999 ||
      (side && side !== (houseNumber % 2 ? "odd" : "even")))) {
    return { status: "not_found", message: "Invalid or conflicting house number." };
  }
  if (conflictsWithByenPostcode(postalCode)) {
    return { status: "not_found", message: "Postal code is outside the Byen lookup." };
  }
  const canonicalKey = getStreetLookupKey(rows, street, aliases);
  const matches = rows.filter((row) => norm(row.street) === canonicalKey);
  if (matches.length === 0) {
    return { status: "not_found", message: "Street was not found in the routing table." };
  }
  const unresolved = matches.find((row) => row.unresolvedReason);
  if (unresolved) {
    return {
      status: "still_ambiguous",
      message: unresolved.unresolvedReason ?? "Street routing is ambiguous.",
    };
  }

  const constrainedByPostalCode = matches.some((row) => row.postalCodes?.length);
  const postalMatches = postalCode
    ? matches.filter(
        (row) => !row.postalCodes?.length || row.postalCodes.includes(postalCode),
      )
    : matches;
  if (postalCode && postalMatches.length === 0) {
    return { status: "not_found", message: "Postal code is not covered by this street rule." };
  }

  const inferredSide: StreetSide | "" = houseNumber
    ? houseNumber % 2 === 0
      ? "even"
      : "odd"
    : side;
  const sideMatches = inferredSide
    ? postalMatches.filter((row) => !row.side || row.side === inferredSide)
    : postalMatches;
  const rangeMatches = houseNumber
    ? sideMatches.filter(
        (row) =>
          (row.from === undefined || houseNumber >= row.from) &&
          (row.to === undefined || houseNumber <= row.to),
      )
    : sideMatches;
  const officialBydeler = Array.from(
    new Set(rangeMatches.map((row) => mapStreetBydelToOfficialBydel(row.bydel)).filter(Boolean)),
  ) as Bydel[];

  if (officialBydeler.length === 1) {
    // One possible district is not proof that the supplied address is covered.
    // A single conditional district still needs the applicable address evidence.
    if (!postalCode && postalMatches.every((row) => row.postalCodes?.length)) {
      return { status: "needs_postal_code", message: "Enter or confirm the postal code." };
    }
    if (houseNumber === undefined &&
        sideMatches.every((row) => row.from !== undefined || row.to !== undefined)) {
      return { status: "needs_house_number", message: "Enter or confirm the house number." };
    }
    if (!inferredSide && postalMatches.every((row) => row.side)) {
      return { status: "needs_side", message: "Select odd or even house number." };
    }
    return {
      status: "single",
      officialBydel: officialBydeler[0],
      message: "",
      matchType: matches.some((row) => row.from !== undefined || row.to !== undefined || row.side)
        ? "range"
        : matches.some((row) => row.postalCodes?.length)
          ? "postal"
          : "exact",
      matchedRule: rangeMatches[0],
    };
  }
  if (!postalCode && constrainedByPostalCode) {
    return { status: "needs_postal_code", message: "Enter or confirm the postal code." };
  }
  if (houseNumber !== undefined && rangeMatches.length === 0) {
    return { status: "not_found", message: "House number is not covered by this street rule." };
  }
  if (houseNumber === undefined && matches.some((row) => row.from !== undefined || row.to !== undefined)) {
    return { status: "needs_house_number", message: "Enter or confirm the house number." };
  }
  if (!side && matches.some((row) => row.side)) {
    return { status: "needs_side", message: "Select odd or even house number." };
  }
  return { status: "still_ambiguous", message: "Street routing is ambiguous." };
}

const AMAGER_OFFICIAL_BYDEL: Bydel = "Amager (2300, 2770 og 2791)";

const OFFICIAL_BYDELER: Bydel[] = [
  AMAGER_OFFICIAL_BYDEL,
  "Bispebjerg",
  "Brønshøj/Husum",
  "Christianshavn",
  "Frederiksberg (post-nr.)",
  "Indre by",
  "Kgs. Enghave (2450)",
  "Nørrebro - indre",
  "Nørrebro - ydre",
  "Ryvang øst",
  "Valby (2500)",
  "Vanløse",
  "Vesterbro",
  "Østerbro - indre",
  "Østerbro - ydre",
];

const BYEN_ALIAS_TO_OFFICIAL_BYDEL: Record<string, Bydel> = {
  // Amager / København S / Tårnby / Dragør
  "2300": AMAGER_OFFICIAL_BYDEL,
  "2770": AMAGER_OFFICIAL_BYDEL,
  "2791": AMAGER_OFFICIAL_BYDEL,
  "københavn s": AMAGER_OFFICIAL_BYDEL,
  "kobenhavn s": AMAGER_OFFICIAL_BYDEL,
  "amager": AMAGER_OFFICIAL_BYDEL,
  "amager vest": AMAGER_OFFICIAL_BYDEL,
  "amager øst": AMAGER_OFFICIAL_BYDEL,
  "amager ost": AMAGER_OFFICIAL_BYDEL,
  "vestamager": AMAGER_OFFICIAL_BYDEL,
  "vest amager": AMAGER_OFFICIAL_BYDEL,
  "sundby": AMAGER_OFFICIAL_BYDEL,
  "sundbyøster": AMAGER_OFFICIAL_BYDEL,
  "sundbyoster": AMAGER_OFFICIAL_BYDEL,
  "sundbyvester": AMAGER_OFFICIAL_BYDEL,
  "ørestad": AMAGER_OFFICIAL_BYDEL,
  "orestad": AMAGER_OFFICIAL_BYDEL,
  "islands brygge": AMAGER_OFFICIAL_BYDEL,
  "tårnby": AMAGER_OFFICIAL_BYDEL,
  "tarnby": AMAGER_OFFICIAL_BYDEL,
  "dragør": AMAGER_OFFICIAL_BYDEL,
  "dragor": AMAGER_OFFICIAL_BYDEL,

  // Other common geocoder/street-list aliases
  "kongens enghave": "Kgs. Enghave (2450)",
  "kgs enghave": "Kgs. Enghave (2450)",
  "kgs. enghave": "Kgs. Enghave (2450)",
  "sydhavnen": "Kgs. Enghave (2450)",
  "2450": "Kgs. Enghave (2450)",
  "valby": "Valby (2500)",
  "2500": "Valby (2500)",
};

export function mapByenGeocodeToOfficialBydel(input: {
  postcode?: string;
  city?: string;
  district?: string;
  subregion?: string;
  region?: string;
}): Bydel | "" {
  const candidates = [
    input.district,
    input.city,
    input.postcode,
    input.subregion,
    input.region,
  ]
    .filter(Boolean)
    .map((value) => norm(String(value)));

  for (const candidate of candidates) {
    const aliasMatch = BYEN_ALIAS_TO_OFFICIAL_BYDEL[candidate];
    if (aliasMatch) return aliasMatch;
  }

  const postcodeMatch = mapPostcodeToBydel(String(input.postcode ?? ""));
  return mapKommuneByenToOfficialBydel(postcodeMatch);
}

export function mapPostcodeToBydel(postcode?: string): KommuneByen | "" {
  const pc = String(postcode ?? "").trim();

  // Bornholm
  if (
    [
      "3700",
      "3720",
      "3730",
      "3740",
      "3751",
      "3760",
      "3770",
      "3782",
      "3790",
    ].includes(pc)
  ) {
    return "Bornholm";
  }

  // Amager / København S / Tårnby / Dragør
  if (["2300", "2770", "2791"].includes(pc)) return "Amager";

  // Bispebjerg / Brønshøj / Nørrebro area
  if (pc === "2400") return "Bispebjerg";
  if (pc === "2700") return "Brønshøj/Husum";
  if (pc === "2200") return "Nørrebro";

  // Frederiksberg
  if (
    [
      "1800",
      "1850",
      "1870",
      "1900",
      "1920",
      "1950",
      "1970",
      "1999",
      "2000",
    ].includes(pc)
  ) {
    return "Frederiksberg";
  }

  // Indre by
  if (
    [
      "1000",
      "1050",
      "1060",
      "1070",
      "1092",
      "1093",
      "1095",
      "1200",
      "1250",
      "1300",
      "1350",
      "1400",
      "1411",
      "1420",
      "1432",
      "1450",
      "1468",
      "1471",
      "1473",
      "1550",
      "1560",
    ].includes(pc)
  ) {
    return "Indre by";
  }

  // Østerbro
  if (["2100", "2150"].includes(pc)) return "Østerbro";

  // Kgs. Enghave / Sydhavnen
  if (pc === "2450") return "Kgs. Enghave";

  // Valby
  if (pc === "2500") return "Valby";

  // Vanløse
  if (pc === "2720") return "Vanløse";

  // Vesterbro
  if (
    [
      "1500",
      "1600",
      "1620",
      "1650",
      "1660",
      "1670",
      "1710",
      "1720",
      "1750",
      "1760",
    ].includes(pc)
  ) {
    return "Vesterbro";
  }

  return "";
}

/**
 * Converts street-list bydeler into the broader Byen kommune groupings.
 * Useful when you only need the broad planning area.
 */
export function mapStreetBydelToKommuneByen(bydel?: string): KommuneByen | "" {
  const b = norm(bydel);

  if (b === "bispebjerg") return "Bispebjerg";
  if (b === "bornholm") return "Bornholm";

  if (b === "brønshøj/husum" || b === "bronshoj/husum") {
    return "Brønshøj/Husum";
  }

  if (b === "frederiksberg") return "Frederiksberg";

  if (
    b === "amager" ||
    b === "amager vest" ||
    b === "amager øst" ||
    b === "amager ost" ||
    b === "vestamager" ||
    b === "vest amager"
  ) {
    return "Amager";
  }

  if (
    b === "kongens enghave" ||
    b === "kgs enghave" ||
    b === "kgs. enghave" ||
    b === "sydhavnen"
  ) {
    return "Kgs. Enghave";
  }

  if (b === "valby") return "Valby";

  if (b === "indre by" || b === "christianshavn") {
    return "Indre by";
  }

  if (
    b === "indre nørrebro" ||
    b === "indre norrebro" ||
    b === "ydre nørrebro" ||
    b === "ydre norrebro" ||
    b === "nørrebro" ||
    b === "norrebro"
  ) {
    return "Nørrebro";
  }

  if (b === "vanløse" || b === "vanlose") return "Vanløse";
  if (b === "vesterbro") return "Vesterbro";

  if (
    b === "indre østerbro" ||
    b === "indre osterbro" ||
    b === "ydre østerbro" ||
    b === "ydre osterbro" ||
    b === "østerbro" ||
    b === "osterbro" ||
    b === "ryvang øst" ||
    b === "ryvang ost"
  ) {
    return "Østerbro";
  }

  return "";
}

/**
 * Converts street-list bydeler into the official Byen matrix labels used by BYEN_MAP.
 * This is the safer helper for GPS + street matching in Byen mode.
 */
export function mapStreetBydelToOfficialBydel(bydel?: string): Bydel | "" {
  const b = norm(bydel);

  const alreadyOfficial = OFFICIAL_BYDELER.find((value) => norm(value) === b);
  if (alreadyOfficial) return alreadyOfficial;

  if (
    b === "amager" ||
    b === "amager vest" ||
    b === "amager øst" ||
    b === "amager ost" ||
    b === "vestamager" ||
    b === "vest amager"
  ) {
    return AMAGER_OFFICIAL_BYDEL;
  }

  if (b === "bispebjerg") return "Bispebjerg";

  if (b === "brønshøj/husum" || b === "bronshoj/husum") {
    return "Brønshøj/Husum";
  }

  if (b === "christianshavn") return "Christianshavn";
  if (b === "frederiksberg") return "Frederiksberg (post-nr.)";
  if (b === "indre by") return "Indre by";

  if (
    b === "kongens enghave" ||
    b === "kgs enghave" ||
    b === "kgs. enghave" ||
    b === "sydhavnen"
  ) {
    return "Kgs. Enghave (2450)";
  }

  if (b === "valby") return "Valby (2500)";

  if (b === "indre nørrebro" || b === "indre norrebro") {
    return "Nørrebro - indre";
  }

  if (b === "ydre nørrebro" || b === "ydre norrebro") {
    return "Nørrebro - ydre";
  }

  if (b === "nørrebro" || b === "norrebro") {
    return "Nørrebro - indre";
  }

  if (b === "ryvang øst" || b === "ryvang ost") {
    return "Ryvang øst";
  }

  if (b === "indre østerbro" || b === "indre osterbro") {
    return "Østerbro - indre";
  }

  if (b === "ydre østerbro" || b === "ydre osterbro") {
    return "Østerbro - ydre";
  }

  if (b === "østerbro" || b === "osterbro") {
    return "Østerbro - indre";
  }

  if (b === "vanløse" || b === "vanlose") return "Vanløse";
  if (b === "vesterbro") return "Vesterbro";

  return "";
}

/**
 * Converts broad postcode-based Byen kommune grouping into an official matrix bydel.
 * This is only a fallback when we do NOT have a street match.
 *
 * Note: some areas are more granular in the official matrix than in postcode form,
 * so this picks the safest/default matrix label available.
 */
export function mapKommuneByenToOfficialBydel(
  kommuneByen?: KommuneByen | "",
): Bydel | "" {
  switch (kommuneByen) {
    case "Amager":
      return AMAGER_OFFICIAL_BYDEL;
    case "Bispebjerg":
      return "Bispebjerg";
    case "Brønshøj/Husum":
      return "Brønshøj/Husum";
    case "Frederiksberg":
      return "Frederiksberg (post-nr.)";
    case "Indre by":
      return "Indre by";
    case "Kgs. Enghave":
      return "Kgs. Enghave (2450)";
    case "Nørrebro":
      return "Nørrebro - indre";
    case "Valby":
      return "Valby (2500)";
    case "Vanløse":
      return "Vanløse";
    case "Vesterbro":
      return "Vesterbro";
    case "Østerbro":
      return "Østerbro - indre";
    default:
      return "";
  }
}

export function mapRegionCityToKommune(
  city?: string,
  subregion?: string,
): Kommune | "" {
  // A substring such as "Valby" in "Store Valby" is not municipality evidence.
  const text = [city, subregion].map((value) => norm(value).replace(/ kommune$/u, ""));

  // -------- NORD --------
  if (text.includes("allerød") || text.includes("alleroed")) return "Allerød";
  if (text.includes("fredensborg")) return "Fredensborg";
  if (text.includes("frederikssund")) return "Frederikssund";
  if (text.includes("gribskov")) return "Gribskov";
  if (text.includes("halsnæs") || text.includes("halsnaes")) return "Halsnæs";
  if (text.includes("helsingør") || text.includes("helsingor")) {
    return "Helsingør";
  }
  if (text.includes("hillerød") || text.includes("hillerod")) {
    return "Hillerød";
  }
  if (
    text.includes("hørsholm") ||
    text.includes("horsholm") ||
    text.includes("hoersholm")
  ) {
    return "Hørsholm";
  }

  // -------- MIDT --------
  if (text.includes("ballerup")) return "Ballerup";

  if (text.includes("smørum") || text.includes("smorum")) {
    return "Egedal (Smørum)";
  }

  if (
    text.includes("ølstykke") ||
    text.includes("olstykke") ||
    text.includes("stenløse") ||
    text.includes("stenlose")
  ) {
    return "Egedal (Ølstykke, Stenløse)";
  }

  if (text.includes("farum")) return "Furesø (Farum)";

  if (
    text.includes("værløse") ||
    text.includes("vaerloese") ||
    text.includes("varlose")
  ) {
    return "Furesø (Værløse)";
  }

  if (text.includes("gentofte")) return "Gentofte";
  if (text.includes("gladsaxe")) return "Gladsaxe";
  if (text.includes("herlev")) return "Herlev";

  if (
    text.includes("lyngby") ||
    text.includes("lyngby-taarbæk") ||
    text.includes("kongens lyngby") ||
    text.includes("kgs. lyngby") ||
    text.includes("kgs lyngby") ||
    text.includes("taarbæk") ||
    text.includes("taarbaek") ||
    text.includes("tårbæk") ||
    text.includes("torbaek")
  ) {
    return "Lyngby-Taarbæk";
  }

  if (text.includes("birkerød") || text.includes("birkeroed")) {
    return "Rudersdal (Birkerød)";
  }

  if (
    text.includes("søllerød") ||
    text.includes("sollerod") ||
    text.includes("soelleroed")
  ) {
    return "Rudersdal (Søllerød)";
  }

  if (text.includes("rødovre") || text.includes("rodovre")) {
    return "Rødovre";
  }

  // -------- SYD --------
  if (text.includes("albertslund")) return "Albertslund";
  if (text.includes("amager vest")) return "Amager Vest";
  if (text.includes("amager øst") || text.includes("amager ost")) {
    return "Amager Øst";
  }
  if (text.includes("brøndby") || text.includes("brondby")) return "Brøndby";
  if (text.includes("dragør") || text.includes("dragor")) return "Dragør";
  if (text.includes("glostrup")) return "Glostrup";
  if (text.includes("hvidovre")) return "Hvidovre";

  if (
    text.includes("høje-taastrup") ||
    text.includes("hoje-taastrup") ||
    text.includes("høje taastrup") ||
    text.includes("hoje taastrup")
  ) {
    return "Høje-Taastrup";
  }

  if (text.includes("ishøj") || text.includes("ishoj")) return "Ishøj";
  if (text.includes("tårnby") || text.includes("tarnby")) return "Tårnby";
  if (text.includes("valby")) return "Valby";
  if (text.includes("vallensbæk") || text.includes("vallensbaek")) {
    return "Vallensbæk";
  }
  if (text.includes("vesterbro")) return "Vesterbro";

  return "";
}

export function isKommuneNord(v: string): v is KommuneNord {
  return [
    "Allerød",
    "Fredensborg",
    "Frederikssund",
    "Gribskov",
    "Halsnæs",
    "Helsingør",
    "Hillerød",
    "Hørsholm",
  ].includes(v);
}

export function isKommuneMidt(v: string): v is KommuneMidt {
  return [
    "Ballerup",
    "Egedal (Smørum)",
    "Egedal (Ølstykke, Stenløse)",
    "Furesø (Farum)",
    "Furesø (Værløse)",
    "Gentofte",
    "Gladsaxe",
    "Herlev",
    "Lyngby-Taarbæk",
    "Rudersdal (Birkerød)",
    "Rudersdal (Søllerød)",
    "Rødovre",
  ].includes(v);
}

export function isKommuneSyd(v: string): v is KommuneSyd {
  return [
    "Albertslund",
    "Amager Vest",
    "Amager Øst",
    "Brøndby",
    "Dragør",
    "Glostrup",
    "Hvidovre",
    "Høje-Taastrup",
    "Ishøj",
    "Tårnby",
    "Valby",
    "Vallensbæk",
    "Vesterbro",
  ].includes(v);
}

export function hospitalLabel(t: (k: string) => string, code: HospitalCode) {
  if (code === "UNKNOWN") return "Ukendt";
  if (code === "GLO_RH" || code === "RH_GLO") return "GLO/RH";
  if (code === "HEH_GEH") return "HEH/GEH";
  if (code === "AMH_HVH") return "AMH/HVH";
  if (code === "HGH_RH") return "HGH/RH";
  if (code === "GLO_NOH") return "GLO/NOH";
  if (code === "BBH_FRH") return "BBH/FRH";
  if (code === "RH_BBH" || code === "BBH_RH") return "BBH/RH";
  if (code === "BOH_RH") return "BOH/RH";

  const key = `dest_h_${code}`;
  const v = t(key);
  return v === key ? code : v;
}
