import type {
  Bydel,
  ByenCategory,
  HospitalCode,
  Kommune,
  RegionCategory,
} from "./types";

export type ByenHospitalMap = Partial<
  Record<Bydel, Partial<Record<ByenCategory, HospitalCode>>>
>;

export type RegionHospitalMap = Partial<
  Record<Kommune, Partial<Record<RegionCategory, HospitalCode>>>
>;

export type DestinationResolutionInput =
  | {
      area: "byen";
      bydel: Bydel | "";
      category: ByenCategory;
      map: ByenHospitalMap;
    }
  | {
      area: "region";
      kommune: Kommune | "";
      category: RegionCategory;
      map: RegionHospitalMap;
    };

// The six discrepancies in docs/REGIONAL_SOURCES_2027.md are unresolved for
// these *cells*. Changing the returned code, timestamp or data source does
// not establish the receiving site. Remove a hold only after clinical review
// of the authorized prehospital instruction and the actual destination data.
const pendingRheumatology = new Set<Kommune>([
  "Allerød", "Fredensborg", "Frederikssund", "Gribskov", "Halsnæs", "Helsingør", "Hillerød", "Hørsholm",
  "Bispebjerg", "Brønshøj/Husum", "Frederiksberg", "Indre by", "Nørrebro", "Vanløse", "Østerbro",
]);
const pendingNeurology = new Set<Kommune>([
  "Albertslund", "Amager Vest", "Amager Øst", "Brøndby", "Dragør", "Glostrup", "Hvidovre",
  "Høje-Taastrup", "Ishøj", "Tårnby", "Valby", "Vallensbæk", "Vesterbro",
]);

// Preserve the same holds previously flagged for street-based results.
// These district names belong to the separate Byen table.
const pendingStreetRheumatology = new Set<Bydel>([
  "Bispebjerg", "Brønshøj/Husum", "Christianshavn", "Frederiksberg (post-nr.)", "Indre by",
  "Nørrebro - indre", "Nørrebro - ydre", "Ryvang øst", "Vanløse", "Østerbro - indre", "Østerbro - ydre",
]);
const pendingStreetNeurology = new Set<Bydel>([
  "Amager (2300, 2770 og 2791)", "Kgs. Enghave (2450)", "Valby (2500)", "Vesterbro",
]);

function needsSiteConfirmation(input: DestinationResolutionInput): boolean {
  if (input.area === "byen") {
    if (!input.bydel) return false;
    if (input.category === "reumatologi") return pendingStreetRheumatology.has(input.bydel);
    return (input.category === "neuro_almen" || input.category === "neuro_apopleksi")
      && pendingStreetNeurology.has(input.bydel);
  }
  if (!input.kommune) return false;
  switch (input.category) {
    case "reumatologi":
      return pendingRheumatology.has(input.kommune);
    case "billeddiagnostik":
      return input.kommune === "Rudersdal (Birkerød)" || input.kommune === "Brønshøj/Husum";
    case "neurologi_ekskl_apopleksi":
    case "apopleksi_ekskl_trombolyse":
      return pendingNeurology.has(input.kommune);
    default:
      return false;
  }
}

export type DestinationResolution =
  | { status: "unlocated" | "unavailable" | "verification_required" }
  | { status: "resolved"; code: Exclude<HospitalCode, "UNKNOWN"> };

export function resolveHospitalRoute(input: DestinationResolutionInput): DestinationResolution {
  if (needsSiteConfirmation(input)) return { status: "verification_required" };
  let code: HospitalCode | undefined;
  if (input.area === "byen") {
    if (!input.bydel) return { status: "unlocated" };
    code = input.map[input.bydel]?.[input.category];
  } else {
    if (!input.kommune) return { status: "unlocated" };
    code = input.map[input.kommune]?.[input.category];
  }
  return !code || code === "UNKNOWN" ? { status: "unavailable" } : { status: "resolved", code };
}

// Code-only consumers must also fail closed. No withheld code is returned.
export function resolveHospitalCode(
  input: DestinationResolutionInput,
): HospitalCode | null {
  const result = resolveHospitalRoute(input);
  if (result.status === "resolved") return result.code;
  return result.status === "unlocated" ? null : "UNKNOWN";
}
