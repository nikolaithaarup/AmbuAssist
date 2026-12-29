import { isReviewBuild } from "../auth/reviewSession";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";

import { db } from "../lib/firebase";

import {
  BYEN_CATEGORIES,
  BYEN_MAP,
  BYEN_STREET_ALIASES,
  STREET_SAMPLE,
} from "../features/destination/data/byen";

export { BYEN_STREET_ALIASES };

import { REGION_BYEN_MAP } from "../features/destination/data/regionByen";
import { REGION_MIDT_MAP } from "../features/destination/data/regionMidt";
import { REGION_NORD_MAP } from "../features/destination/data/regionNord";
import { REGION_SYD_MAP } from "../features/destination/data/regionSyd";
import {
  applyReviewedStreetCorrections,
  hasVisitationCoverage,
  parseVisitationData,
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
  version: "local",
  byen: {
    categories: BYEN_CATEGORIES,
    map: BYEN_MAP,
    aliases: BYEN_STREET_ALIASES,
    streetSample: STREET_SAMPLE,
  },
  region: {
    categories: [],
    map: {
      ...REGION_NORD_MAP,
      ...REGION_MIDT_MAP,
      ...REGION_SYD_MAP,
      ...REGION_BYEN_MAP,
    },
  },
};

function safeParseCached(value: string | null): BackendVisitationData | null {
  if (!value) return null;

  try {
    const parsed = parseVisitationData(JSON.parse(value));
    return parsed && hasVisitationCoverage(parsed, LOCAL_VISITATION_DATA)
      ? parsed
      : null;
  } catch {
    return null;
  }
}

export async function loadVisitationData(): Promise<BackendVisitationData> {
  if (isReviewBuild) return LOCAL_VISITATION_DATA;
  const cached = safeParseCached(await AsyncStorage.getItem(CACHE_KEY));
  const fallback = () => cached ? applyReviewedStreetCorrections(cached, LOCAL_VISITATION_DATA) : LOCAL_VISITATION_DATA;

  try {
    const published = await fetchPublishedVisitation();
    if (published) {
      const update = resolveVisitationUpdate(
        published,
        cached,
        LOCAL_VISITATION_DATA,
      );
      if (update.dataToCache) {
        await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(update.dataToCache));
        return update.data;
      }
    }

    const regionRef = doc(db, "visitation_regions", "regionh");
    const regionSnap = await getDoc(regionRef);

    if (!regionSnap.exists()) {
      return fallback();
    }

    const activeVersion = String(regionSnap.data()?.activeVersion || "v1");

    const areasRef = collection(
      db,
      "visitation_regions",
      "regionh",
      "versions",
      activeVersion,
      "areas",
    );

    const areasSnap = await getDocs(areasRef);

    const areas: Record<string, any> = {};
    areasSnap.forEach((areaDoc) => {
      areas[areaDoc.id] = areaDoc.data();
    });

    const byenArea = areas.byen;
    const regionByenArea = areas.regionByen;
    const regionMidtArea = areas.regionMidt;
    const regionNordArea = areas.regionNord;
    const regionSydArea = areas.regionSyd;

    if (!byenArea || !regionMidtArea) {
      return fallback();
    }

    const backendData: BackendVisitationData = {
      version: activeVersion,
      updatedAt: String(regionSnap.data()?.updatedAt ?? ""),
      byen: {
        categories: byenArea.categories ?? BYEN_CATEGORIES,
        map: byenArea.map ?? BYEN_MAP,
        aliases: byenArea.aliases ?? BYEN_STREET_ALIASES,
        streetSample: byenArea.streetSample ?? STREET_SAMPLE,
      },
      region: {
        categories:
          regionMidtArea.categories ?? LOCAL_VISITATION_DATA.region.categories,
        map: {
          ...(regionNordArea?.map ?? {}),
          ...(regionMidtArea?.map ?? {}),
          ...(regionSydArea?.map ?? {}),
          ...(regionByenArea?.map ?? {}),
        },
      },
    };

    const update = resolveVisitationUpdate(
      backendData,
      cached,
      LOCAL_VISITATION_DATA,
    );
    if (!update.dataToCache) {
      console.log("Could not use backend visitation data: validation or coverage failed");
      return update.data;
    }

    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(update.dataToCache));

    return update.data;
  } catch (error) {
    console.log("Could not load backend visitation data:", error);
    return fallback();
  }
}
