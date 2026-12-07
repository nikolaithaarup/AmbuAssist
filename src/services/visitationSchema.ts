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
 * cells from different publication versions.
 */
export function hasVisitationCoverage(
  data: BackendVisitationData,
  baseline: BackendVisitationData,
): boolean {
  const covers = (
    candidate: Record<string, Partial<Record<string, HospitalCode>> | undefined>,
    required: Record<string, Partial<Record<string, HospitalCode>> | undefined>,
  ) => Object.entries(required).every(([geography, cells]) =>
    Object.keys(cells ?? {}).every((category) =>
      candidate[geography]?.[category] !== undefined,
    ),
  );
  // Do not let an older snapshot erase a visually verified street correction.
  // Validate these canonical rule sets as a unit rather than mixing versions.
  const protectedKeys = new Set(["jagtvej", "jernbane allé", "rødkilde plads", "skellet"]);
  const signatures = (rows: StreetSampleRow[]) => {
    const byStreet = new Map<string, Set<string>>();
    for (const row of rows) {
      const key = norm(row.street);
      if (!protectedKeys.has(key)) continue;
      const street = byStreet.get(key) ?? new Set<string>();
      street.add(JSON.stringify([
        mapStreetBydelToOfficialBydel(row.bydel),
        row.from ?? null, row.to ?? null, row.side ?? null,
        [...new Set(row.postalCodes ?? [])].sort(), row.unresolvedReason ?? "",
      ]));
      byStreet.set(key, street);
    }
    return byStreet;
  };
  const reviewedRules = signatures(baseline.byen.streetSample);
  const publishedRules = signatures(data.byen.streetSample);
  const coversReviewedRules = [...reviewedRules].every(([key, required]) => {
    const candidate = publishedRules.get(key);
    const alias = data.byen.aliases?.[key];
    return (!alias || alias === key) && candidate?.size === required.size &&
      [...required].every((signature) => candidate.has(signature));
  });
  return coversReviewedRules &&
    covers(data.byen.map, baseline.byen.map) &&
    covers(data.region.map, baseline.region.map) &&
    (baseline.byen.streetSample.length === 0 || data.byen.streetSample.length > 0);
}

export function resolveVisitationUpdate(
  remote: unknown,
  cached: BackendVisitationData | null,
  local: BackendVisitationData,
): VisitationUpdate {
  const validatedRemote = parseVisitationData(remote);

  if (validatedRemote && hasVisitationCoverage(validatedRemote, local)) {
    return { data: validatedRemote, dataToCache: validatedRemote };
  }

  return {
    data: cached && hasVisitationCoverage(cached, local) ? cached : local,
    dataToCache: null,
  };
}
