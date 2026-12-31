import AsyncStorage from "@react-native-async-storage/async-storage";
import { collection, doc, getDocFromServer, getDocsFromServer } from "firebase/firestore";

import { db } from "../lib/firebase";

import {
  BYEN_CATEGORIES,
  BYEN_MAP,
  BYEN_STREET_ALIASES,
  STREET_SAMPLE,
} from "../features/destination/data/byen";

export { BYEN_STREET_ALIASES };

import { REGION_BYEN_MAP } from "../features/destination/data/regionByen";
import { REGION_MIDT_MAP, REGION_MIDT_CATEGORIES } from "../features/destination/data/regionMidt";
import { REGION_NORD_MAP } from "../features/destination/data/regionNord";
import { REGION_SYD_MAP } from "../features/destination/data/regionSyd";
import {
  parseVisitationData,
  visitationDataSchema,
  hasVisitationCoverage,
  canSupersede,
  resolveVisitationUpdate,
  type BackendVisitationData,
} from "./visitationSchema";
import { fetchPublishedVisitation } from "./visitationRemote";

export type {
  BackendVisitationData,
  StreetSampleRow,
  VisitationCategory,
} from "./visitationSchema";

const CACHE_KEY = "ambuassist_visitation_regionh_v1";

export const LOCAL_VISITATION_DATA: BackendVisitationData = {
  version: "c1043b7",
  byen: {
    categories: BYEN_CATEGORIES,
    map: BYEN_MAP,
    aliases: BYEN_STREET_ALIASES,
    streetSample: STREET_SAMPLE,
  },
  region: {
    categories: REGION_MIDT_CATEGORIES,
    map: {
      ...REGION_NORD_MAP,
      ...REGION_MIDT_MAP,
      ...REGION_SYD_MAP,
      ...REGION_BYEN_MAP,
    },
  },
};

export type VisitationSnapshot = {
  source: "unavailable";
  reason: "unreadable" | "expired";
  version?: string;
} | {
  data: BackendVisitationData;
  source: "bundle" | "cache" | "portal" | "firestore";
  notSaved?: boolean;
};

function fallback(cached: BackendVisitationData | null): VisitationSnapshot {
  const { data } = resolveVisitationUpdate(null, cached, LOCAL_VISITATION_DATA);
  return { data, source: data === LOCAL_VISITATION_DATA ? "bundle" : "cache" };
}

// Do not fill missing areas from a different revision. The legacy seeder
// uses one exact ISO timestamp for the pointer and all five area documents.
async function legacyPublication(): Promise<unknown> {
  const ref = doc(db, "visitation_regions", "regionh");
  const pointer = (await getDocFromServer(ref)).data();
  const version = pointer?.activeVersion;
  if (typeof version !== "string" || !/^[a-zA-Z0-9._-]{1,100}$/.test(version) ||
      typeof pointer?.updatedAt !== "string") return null;
  const snapshot = await getDocsFromServer(collection(ref, "versions", version, "areas"));
  const areas = new Map(snapshot.docs.map(row => [row.id, row.data()]));
  const city = areas.get("byen");
  const keys = ["regionNord", "regionMidt", "regionSyd", "regionByen"];
  if (areas.size !== 5 || !city || !keys.every(key => areas.has(key)) ||
      [...areas.values()].some(area => area.updatedAt !== pointer.updatedAt)) return null;
  const map: Record<string, unknown> = {};
  for (const key of keys) {
    const area = areas.get(key)!;
    if (typeof area.map !== "object" || !area.map || Array.isArray(area.map) ||
        !Object.keys(area.map).length ||
        JSON.stringify(area.categories) !== JSON.stringify(areas.get("regionMidt")!.categories)) return null;
    for (const [name, row] of Object.entries(area.map)) {
      if (name in map) return null;
      map[name] = row;
    }
  }
  const check = (await getDocFromServer(ref)).data();
  if (check?.activeVersion !== version || check.updatedAt !== pointer.updatedAt) return null;
  return {
    version, updatedAt: pointer.updatedAt,
    effectiveFrom: pointer.effectiveFrom, effectiveUntil: pointer.effectiveUntil,
    byen: city, region: { categories: areas.get("regionMidt")!.categories, map },
  };
}

async function commitPublication(
  remote: unknown,
  source: "portal" | "firestore",
  canWrite: boolean,
): Promise<VisitationSnapshot> {
  let cached: BackendVisitationData | null = null;
  const unreadable = { source: "unavailable", reason: "unreadable" } as const;
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (raw !== null) {
      // A present but invalid copy may contain newer withdrawals. Only an
      // explicitly absent key permits initial use of the bundled matrix.
      const prior = visitationDataSchema.safeParse(JSON.parse(raw));
      if (!prior.success) return unreadable;
      const previous = prior.data as BackendVisitationData;
      if (!hasVisitationCoverage(previous, LOCAL_VISITATION_DATA)) return unreadable;
      cached = parseVisitationData(previous);
      if (!cached) {
        // An expired publication remains a revision and withdrawal floor.
        // Never render it. Allow a complete current successor to recover.
        const candidate = parseVisitationData(remote);
        if (!candidate || candidate.version === LOCAL_VISITATION_DATA.version ||
            !hasVisitationCoverage(candidate, LOCAL_VISITATION_DATA) ||
            !canSupersede(candidate, previous)) {
          return { source: "unavailable", reason: "expired", version: previous.version };
        }
      }
    }
  } catch {
    return unreadable;
  }
  if (!remote) return fallback(cached);
  const update = resolveVisitationUpdate(remote, cached, LOCAL_VISITATION_DATA);
  if (!update.dataToCache) {
    return { data: update.data, source: update.data === LOCAL_VISITATION_DATA ? "bundle" : "cache" };
  }
  if (canWrite) {
    try {
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(update.dataToCache));
      return { data: update.data, source };
    } catch { /* The in-memory version is usable but has not been saved. */ }
  }
  return { data: update.data, source, notSaved: true };
}

// Read prior withdrawals before exposing the first result. Do not have a
// delayed network refresh race an already selected district or old snapshot.
export function readVisitationCache(): Promise<VisitationSnapshot> {
  return commitPublication(null, "portal", false);
}

let pending: Promise<VisitationSnapshot> | undefined;
async function refresh(): Promise<VisitationSnapshot> {
  let remote: unknown = null;
  let source: "portal" | "firestore" = "portal";
  try {
    remote = await fetchPublishedVisitation();
    if (remote === null) {
      source = "firestore";
      remote = await legacyPublication();
    }
  } catch { /* Offline / denied. Never patch together two remote sources. */ }

  // Fetch outside the lock. Read and compare the latest cache inside it, so
  // a delayed tab cannot roll back a newer completed update.
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    try {
      if (typeof navigator !== "undefined" && navigator.locks?.request) {
        return await navigator.locks.request(CACHE_KEY, () => commitPublication(remote, source, true));
      }
    } catch { return commitPublication(null, source, false); }
    return commitPublication(remote, source, false);
  }
  return commitPublication(remote, source, true);
}

export function loadVisitationSnapshot(): Promise<VisitationSnapshot> {
  return pending ??= refresh().finally(() => { pending = undefined; });
}

export async function loadVisitationData(): Promise<BackendVisitationData> {
  const snapshot = await loadVisitationSnapshot();
  if (snapshot.source === "unavailable") throw new Error("VISITATION_UNAVAILABLE");
  return snapshot.data;
}
