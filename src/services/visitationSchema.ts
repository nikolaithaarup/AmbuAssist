import { z } from "zod";
import { copenhagenDay } from "../lib/copenhagen";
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
  effectiveFrom?: string;
  effectiveUntil?: string;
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
    from: z.number().int().positive().max(9999).optional(),
    to: z.number().int().positive().max(9999).optional(),
    side: z.enum(["odd", "even"]).optional(),
    postalCodes: z
      .array(z.string().regex(/^\d{4}$/))
      .min(1).max(MAX_POSTAL_CODES_PER_RULE)
      .optional(),
    unresolvedReason: z.string().trim().min(1).max(500).optional(),
  })
  .strict().refine(row => row.from === undefined || row.to === undefined || row.from <= row.to);

export const visitationDataSchema = z.object({
  version: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/),
  updatedAt: z.iso.datetime({ offset: true }).optional(),
  effectiveFrom: z.iso.date().optional(),
  effectiveUntil: z.iso.date().optional(),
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
  if (!result.success) return null;
  const { updatedAt, effectiveFrom, effectiveUntil } = result.data;
  const day = copenhagenDay();
  if ((updatedAt && Date.parse(updatedAt) > Date.now()) ||
      (effectiveFrom && effectiveFrom > day) || (effectiveUntil && effectiveUntil < day)) return null;
  return result.data as BackendVisitationData;
}

export type VisitationUpdate = {
  data: BackendVisitationData;
  dataToCache: BackendVisitationData | null;
};

/**
 * A structurally valid but partial snapshot must not silently erase the
 * reviewed bundled matrix. Require every baseline geography/category cell;
 * explicit UNKNOWN remains a valid, intentional value. Do not mix individual
 * cells from different publication versions.
 */
export function hasVisitationCoverage(
  data: BackendVisitationData,
  baseline: BackendVisitationData,
): boolean {
  const covers = (
    candidate: Record<string, Partial<Record<string, HospitalCode>> | undefined>,
    required: Record<string, Partial<Record<string, HospitalCode>> | undefined>,
  ) => Object.keys(candidate).length === Object.keys(required).length &&
    Object.entries(required).every(([geography, cells]) => {
      const row = candidate[geography];
      return !!row && Object.keys(row).length === Object.keys(cells ?? {}).length &&
        // A new receiving site needs a separately reviewed release. A
        // publication may still withdraw a destination immediately.
        Object.entries(cells ?? {}).every(([category, code]) =>
          row[category] === code || row[category] === "UNKNOWN");
    });
  const categoriesMatch = (candidate: VisitationCategory[], required: VisitationCategory[]) =>
    candidate.length === required.length && required.every(({ key, labelKey }) =>
      candidate.some(item => item.key === key && item.labelKey === labelKey));
  if (!covers(data.byen.map, baseline.byen.map) || !covers(data.region.map, baseline.region.map) ||
      !categoriesMatch(data.byen.categories, baseline.byen.categories) ||
      !categoriesMatch(data.region.categories, baseline.region.categories)) return false;

  // Validate complete normalized rule sets, not just row counts. In particular
  // an alias cannot bypass a hold, a split or a constrained number band.
  const { aliases = {}, streetSample } = applyReviewedStreetCorrections(data, baseline).byen;
  const requiredAliases = baseline.byen.aliases ?? {};
  if (Object.keys(aliases).length !== Object.keys(requiredAliases).length ||
      !Object.entries(requiredAliases).every(([key, target]) => aliases[key] === target)) return false;
  const group = (rows: StreetSampleRow[]) => {
    const groups = new Map<string, StreetSampleRow[]>();
    for (const row of rows) {
      const key = norm(row.street);
      const group = groups.get(key);
      if (group) group.push(row);
      else groups.set(key, [row]);
    }
    return groups;
  };
  const expected = group(baseline.byen.streetSample);
  const actual = group(streetSample);
  if (actual.size !== expected.size) return false;
  for (const [key, rules] of expected) {
    const rows = actual.get(key);
    if (!rows || rows.some(row => /\(.*\bnr\./iu.test(row.street))) return false;
    if (rows.length === 1 && rows[0].unresolvedReason) continue;
    if (rules.length !== rows.length ||
        !rows.every(row => rules.some(rule => norm(row.bydel) === norm(rule.bydel))) ||
        !sameStreetRules(rows, rules)) return false;
  }
  return true;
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
    if (!affected.length) continue;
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

// A timestamp is publication metadata, never a clinical effective date.
// Incomparable revisions cannot replace a known-good snapshot.
export function canSupersede(next: BackendVisitationData, previous: BackendVisitationData) {
  if (next.version === previous.version) {
    return JSON.stringify(next) === JSON.stringify(previous);
  }
  const parse = (version: string) => /^(.*?)(\d+)$/.exec(version);
  const a = parse(next.version);
  const b = parse(previous.version);
  const comparable = a && b && a[1] === b[1];
  if (a && b && comparable && !(Number(a[2]) > Number(b[2]))) return false;
  if (previous.updatedAt) {
    if (!next.updatedAt || Date.parse(next.updatedAt) < Date.parse(previous.updatedAt)) return false;
    if (!comparable && Date.parse(next.updatedAt) === Date.parse(previous.updatedAt)) return false;
  } else if (!comparable) return false;
  if (previous.effectiveFrom && (!next.effectiveFrom || next.effectiveFrom < previous.effectiveFrom)) return false;
  // A newer timestamp alone is insufficient to lift a previously stored hold.
  return hasVisitationCoverage(next, previous);
}

export function resolveVisitationUpdate(
  remote: unknown,
  cached: BackendVisitationData | null,
  local: BackendVisitationData,
): VisitationUpdate {
  const validatedRemote = parseVisitationData(remote);
  const previous = cached && parseVisitationData(cached) && hasVisitationCoverage(cached, local) ? cached : null;
  if (validatedRemote && validatedRemote.version !== local.version &&
      hasVisitationCoverage(validatedRemote, local) &&
      (!previous || canSupersede(validatedRemote, previous))) {
    return { data: applyReviewedStreetCorrections(validatedRemote, local), dataToCache: validatedRemote };
  }
  return {
    data: previous ? applyReviewedStreetCorrections(previous, local) : local,
    dataToCache: null,
  };
}
