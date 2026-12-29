import { z } from "zod";
import { mapStreetBydelToOfficialBydel, norm } from "../domain/destination/routing";

import type {
  Bydel,
  ByenCategory,
  HospitalCode,
  Kommune,
  RegionCategory,
} from "../features/destination/types";

const MAX_CATEGORY_COUNT = 128;
const MAX_POSTAL_CODES_PER_RULE = 100;
const MAX_STREET_RULE_COUNT = 10_000;

export type VisitationCategory = {
  key: string;
  labelKey: string;
};

export type StreetSampleRow = {
  street: string;
  bydel: string;
  from?: number;
  to?: number;
  side?: "odd" | "even";
  postalCodes?: string[];
  unresolvedReason?: string;
};

export type BackendVisitationData = {
  version: string;
  updatedAt?: string;
  byen: {
    categories: VisitationCategory[];
    map: Record<Bydel, Partial<Record<ByenCategory, HospitalCode>>>;
    aliases?: Record<string, string>;
    streetSample: StreetSampleRow[];
  };
  region: {
    categories: VisitationCategory[];
    map: Partial<
      Record<Kommune, Partial<Record<RegionCategory, HospitalCode>>>
    >;
  };
};

const hospitalCodeSchema = z.enum([
  "AMH",
  "BBH",
  "BOH",
  "FRH",
  "GEH",
  "GLO",
  "HEH",
  "HVH",
  "NOH",
  "NOH_F",
  "RH",
  "UNKNOWN",
  "GLO_RH",
  "RH_GLO",
  "HEH_GEH",
  "AMH_HVH",
  "HGH_RH",
  "GLO_NOH",
  "BBH_FRH",
  "RH_BBH",
  "BBH_RH",
  "BOH_RH",
]);

const byenCategorySchema = z.enum([
  "hospital",
  "medicin",
  "reumatologi",
  "gaskir",
  "neuro_apopleksi",
  "neuro_almen",
  "kardiologi",
  "ortkir",
  "paediatri",
  "gyn",
  "uro",
]);

const regionCategorySchema = z.enum([
  "traumecenter",
  "akutmodtagelse",
  "medicinsk_modtagelse",
  "akutklinik",
  "kirurgi_mave_tarm",
  "boernekirurgi",
  "ortopaedkirurgi",
  "ortopaedkirurgi_boern_u16",
  "karkirurgi",
  "thoraxkirurgi",
  "neurokirurgi",
  "urologi",
  "plastkirurgi",
  "mammakirurgi",
  "kardiologi",
  "lungemedicin",
  "gastroenterologi",
  "endokrinologi",
  "geriatrisk",
  "reumatologi",
  "infektionsmedicin",
  "nefrologi",
  "haematologi",
  "neurologi_ekskl_apopleksi",
  "apopleksi_ekskl_trombolyse",
  "gynaekologi",
  "obstetrik",
  "paediatri",
  "billeddiagnostik",
  "klinisk_onkologi",
  "palliativ_enhed",
  "oftalmologi",
  "oere_naese_hals",
  "audiologi",
  "odontologi",
  "dermato_venerologi",
  "allergologi",
  "arbejds_miljoemedicin",
  "socialmedicin",
]);

const categorySchema = <T extends z.ZodType>(key: T) =>
  z.object({
    key,
    labelKey: z.string().min(1),
  });

const streetSampleSchema = z
  .object({
    street: z.string().min(1),
    bydel: z.string().min(1),
    from: z.number().optional(),
    to: z.number().optional(),
    side: z.enum(["odd", "even"]).optional(),
    postalCodes: z
      .array(z.string().regex(/^\d{4}$/))
      .max(MAX_POSTAL_CODES_PER_RULE)
      .optional(),
    unresolvedReason: z.string().optional(),
  })
  .passthrough();

export const visitationDataSchema = z.object({
  version: z.string().min(1),
  updatedAt: z.string().optional(),
  byen: z.object({
    categories: z.array(categorySchema(byenCategorySchema)).max(MAX_CATEGORY_COUNT),
    map: z.record(
      z.string(),
      z.partialRecord(byenCategorySchema, hospitalCodeSchema),
    ),
    aliases: z.record(z.string(), z.string()).optional(),
    streetSample: z.array(streetSampleSchema).max(MAX_STREET_RULE_COUNT),
  }),
  region: z.object({
    categories: z.array(categorySchema(regionCategorySchema)).max(MAX_CATEGORY_COUNT),
    map: z.record(
      z.string(),
      z.partialRecord(regionCategorySchema, hospitalCodeSchema),
    ),
  }),
});

export function parseVisitationData(
  value: unknown,
): BackendVisitationData | null {
  const result = visitationDataSchema.safeParse(value);
  return result.success ? (result.data as BackendVisitationData) : null;
}

export type VisitationUpdate = {
  data: BackendVisitationData;
  dataToCache: BackendVisitationData | null;
};

/**
 * A structurally valid but partial snapshot must not silently erase the
 * reviewed bundled matrix. Require every baseline geography/category cell;
 * explicit UNKNOWN remains a valid, intentional value. Do not mix individual
 * cells from different publication versions. The existing Region H namespace
 * must not introduce additional geographies into the manual selector.
 */
export function hasVisitationCoverage(
  data: BackendVisitationData,
  baseline: BackendVisitationData,
): boolean {
  const covers = (
    candidate: Record<string, Partial<Record<string, HospitalCode>> | undefined>,
    required: Record<string, Partial<Record<string, HospitalCode>> | undefined>,
  ) => Object.keys(candidate).length === Object.keys(required).length &&
    Object.entries(required).every(([geography, cells]) =>
      Object.prototype.hasOwnProperty.call(candidate, geography) &&
      Object.keys(cells ?? {}).every((category) =>
        candidate[geography]?.[category] !== undefined,
      ),
    );
  return covers(data.byen.map, baseline.byen.map) &&
    covers(data.region.map, baseline.region.map) &&
    coversStreetTable(data.byen, baseline.byen);
}

// These are the exact old rules from the shipped dataset and Portal bootstrap.
const LEGACY_STREET_RULES: StreetSampleRow[][] = [
  [
    { street: "Jagtvej", bydel: "Nørrebro - indre", from: 2, to: 118, side: "even" },
    { street: "Jagtvej", bydel: "Østerbro - indre", from: 120, side: "even" },
    { street: "Jagtvej (ulige)", bydel: "Nørrebro - ydre" },
  ],
  [{ street: "Jernbane Allé", bydel: "Vanløse" }],
  [{ street: "Rødkilde Plads", bydel: "Vanløse" }],
  [{ street: "Skellet", bydel: "Frederiksberg (post-nr.)" }],
];
const PORTAL_JAGTVEJ_DUPLICATES: StreetSampleRow[] = [
  { street: "Jagtvej (120-)", bydel: "Østerbro - indre" },
  { street: "Jagtvej (2-118)", bydel: "Nørrebro - indre" },
];

function streetRuleSignature(row: StreetSampleRow): string {
  return JSON.stringify([
    norm(row.street), mapStreetBydelToOfficialBydel(row.bydel),
    row.from ?? null, row.to ?? null, row.side ?? null,
    [...new Set(row.postalCodes ?? [])].sort(), row.unresolvedReason ?? "",
  ]);
}

function sameStreetRules(left: StreetSampleRow[], right: StreetSampleRow[]): boolean {
  const signatures = new Set(left.map(streetRuleSignature));
  const required = new Set(right.map(streetRuleSignature));
  return signatures.size === required.size && [...required].every((rule) => signatures.has(rule));
}

// A single valid street is not a complete publication. Reject missing streets,
// truncated splits and dangling aliases, while allowing reassigned destinations
// and the exact older representations repaired below. Keep the stored data raw.
function coversStreetTable(
  candidate: BackendVisitationData["byen"],
  baseline: BackendVisitationData["byen"],
): boolean {
  const groupRules = (rows: StreetSampleRow[]) => {
    const groups = new Map<string, StreetSampleRow[]>();
    for (const row of rows) {
      const key = norm(row.street);
      const group = groups.get(key);
      if (group) group.push(row);
      else groups.set(key, [row]);
    }
    return groups;
  };
  // Only split streets need canonical signatures. Avoid repeated district
  // normalization for the thousands of single-row entries during startup.
  const distinctCount = (rows: StreetSampleRow[]) =>
    rows.length > 1 ? new Set(rows.map(streetRuleSignature)).size : rows.length;
  const actual = groupRules(candidate.streetSample);
  for (const [street, expected] of groupRules(baseline.streetSample)) {
    if (distinctCount(actual.get(street) ?? []) >= distinctCount(expected)) continue;
    const legacy = LEGACY_STREET_RULES.find((group) => norm(group[0].street) === street);
    if (!legacy) return false;
    const keys = new Set(legacy.map((row) => norm(row.street)));
    if (!sameStreetRules([...keys].flatMap((key) => actual.get(key) ?? []), legacy)) {
      return false;
    }
  }

  // Legacy snapshots can omit the entire alias field. The reader already uses
  // the bundled aliases in that case, so validate those targets too.
  const aliases = candidate.aliases ?? baseline.aliases ?? {};
  return Object.values(aliases).every((target) => actual.has(target)) &&
    Object.entries(baseline.aliases ?? {}).every(([alias, target]) => aliases[alias] === target);
}

/** Repair only known legacy rules. Never discard an otherwise valid published
 * snapshot or change its hospital matrix because one street differs. Unknown
 * conflicting rules fail closed on that street, with the original snapshot
 * preserved in storage so a subsequent Portal publication can resolve it. */
export function applyReviewedStreetCorrections(
  data: BackendVisitationData,
  baseline: BackendVisitationData,
): BackendVisitationData {
  let streetSample = data.byen.streetSample;
  let aliases = data.byen.aliases;
  for (const legacy of LEGACY_STREET_RULES) {
    const key = norm(legacy[0].street);
    const reviewed = baseline.byen.streetSample.filter((row) => norm(row.street) === key);
    if (!reviewed.length) continue;
    const duplicates = key === "jagtvej" ? PORTAL_JAGTVEJ_DUPLICATES : [];
    const legacyKeys = new Set([...legacy, ...duplicates].map((row) => norm(row.street)));
    const affected = streetSample.filter((row) => legacyKeys.has(norm(row.street)));
    const alias = aliases && Object.prototype.hasOwnProperty.call(aliases, key) ? aliases[key] : undefined;
    const knownDuplicateSignatures = new Set(duplicates.map(streetRuleSignature));
    const distinctRules = affected.filter((row) => !knownDuplicateSignatures.has(streetRuleSignature(row)));
    if ((!alias || alias === key) && sameStreetRules(distinctRules, reviewed)) continue;
    const allowed = (!alias || alias === key || legacyKeys.has(alias)) && sameStreetRules(distinctRules, legacy);
    streetSample = streetSample.filter((row) => !legacyKeys.has(norm(row.street))).concat(
      allowed ? reviewed : [{
        street: reviewed[0].street,
        bydel: reviewed[0].bydel,
        unresolvedReason: "Gadens publicerede regel kunne ikke bekræftes. Se den officielle visitationsvejledning.",
      }],
    );
    if (aliases) {
      aliases = Object.fromEntries(Object.entries(aliases)
        .filter(([name]) => !legacyKeys.has(name))
        .map(([name, target]) => [name, legacyKeys.has(target) ? key : target]));
    }
  }
  return streetSample === data.byen.streetSample ? data :
    { ...data, byen: { ...data.byen, streetSample, ...(aliases ? { aliases } : {}) } };
}

export function resolveVisitationUpdate(
  remote: unknown,
  cached: BackendVisitationData | null,
  local: BackendVisitationData,
): VisitationUpdate {
  const validatedRemote = parseVisitationData(remote);

  if (validatedRemote && hasVisitationCoverage(validatedRemote, local)) {
    return { data: applyReviewedStreetCorrections(validatedRemote, local), dataToCache: validatedRemote };
  }

  return {
    data: cached && hasVisitationCoverage(cached, local) ? applyReviewedStreetCorrections(cached, local) : local,
    dataToCache: null,
  };
}
