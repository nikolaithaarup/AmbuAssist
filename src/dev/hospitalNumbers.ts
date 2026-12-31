import AsyncStorage from "@react-native-async-storage/async-storage";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../lib/firebase";
import { HOSPITAL_PHONE_FALLBACK } from "../data/hospitalNumbersFallback";

export type HospitalPhoneNumber = {
  id: string;
  active: boolean;
  hospitalCode: string;
  hospitalName: string;
  specialtyKey: string;
  displayNameDa: string;
  displayNameEn: string;
  phone: string;
  updatedAt?: string;
  source: "firestore" | "bundled";
};

const COLLECTION_NAME = "hospital_numbers";
const recent = new Map<string, HospitalPhoneNumber[]>();
const cacheKey = (code: string) => `aa_hospital_directory_v1_${code}`;
function usable(item: HospitalPhoneNumber, code: string) {
  return item && item.active === true && item.hospitalCode === code &&
    typeof item.specialtyKey === "string" && !!item.specialtyKey &&
    typeof item.displayNameDa === "string" && typeof item.displayNameEn === "string" &&
    typeof item.phone === "string" && /^(?:\+45)?\d{8}$/.test(item.phone);
}
function sortRows(rows: HospitalPhoneNumber[]) {
  return rows.sort((a,b) => a.specialtyKey === "main" && b.specialtyKey !== "main" ? 1 : b.specialtyKey === "main" && a.specialtyKey !== "main" ? -1 : a.displayNameDa.localeCompare(b.displayNameDa,"da"));
}
function offlineRows(rows: HospitalPhoneNumber[], code: string) {
  return sortRows(rows.filter(item => usable(item,code)).map(item => ({...item, source:"bundled" as const,
    displayNameDa: `${item.displayNameDa} (offline)`, displayNameEn: `${item.displayNameEn} (offline)`})));
}


function mapDocToHospitalPhoneNumber(docSnap: any): HospitalPhoneNumber {
  const data = docSnap.data();

  return {
    id: docSnap.id,
    active: data.active === true && !data.deleted && !data.tombstone && !data.tombstoned && !data.inactive && !data.deletedAt && (!data.status || data.status === "active"),
    hospitalCode: String(data.hospitalCode ?? ""),
    hospitalName: String(data.hospitalName ?? ""),
    specialtyKey: String(data.specialtyKey ?? "main"),
    displayNameDa: String(data.displayNameDa ?? ""),
    displayNameEn: String(data.displayNameEn ?? ""),
    phone: String(data.phone ?? ""),
    updatedAt: data.updatedAt
      ? String(
          typeof data.updatedAt?.toDate === "function"
            ? data.updatedAt.toDate().toISOString()
            : data.updatedAt,
        )
      : undefined,
    source: "firestore",
  };
}

export async function getHospitalPhoneNumbersByCode(
  hospitalCode: string,
): Promise<HospitalPhoneNumber[]> {
  const q = query(
    collection(db, COLLECTION_NAME),
    where("hospitalCode", "==", hospitalCode),
  );

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const snap = await Promise.race([
      getDocs(q),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("HOSPITAL_PHONE_TIMEOUT")), 5_000);
      }),
    ]);
    if (snap.metadata?.fromCache) throw new Error("HOSPITAL_PHONE_OFFLINE");
    const rows = sortRows(snap.docs.map(mapDocToHospitalPhoneNumber).filter(item => usable(item,hospitalCode)));
    // An empty authoritative snapshot is also authoritative. Cache it so
    // deleted/inactive contacts cannot be restored by a later offline lookup.
    recent.set(hospitalCode, rows);
    try { await AsyncStorage.setItem(cacheKey(hospitalCode), JSON.stringify(rows)); } catch {}
    return rows;
  } catch (error) {
    if (__DEV__) console.warn("Using offline directory", error);
    const last = recent.get(hospitalCode);
    if (last !== undefined) return offlineRows(last, hospitalCode);
    try {
      const stored = await AsyncStorage.getItem(cacheKey(hospitalCode));
      if (stored !== null) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return offlineRows(parsed,hospitalCode);
      }
    } catch {}
    return offlineRows(HOSPITAL_PHONE_FALLBACK.map(item => ({...item,active:true,source:"bundled" as const})),hospitalCode);
  } finally { if (timer !== undefined) clearTimeout(timer); }

}

export async function getHospitalPhoneNumber(
  hospitalCode: string,
  specialtyKey: string,
): Promise<HospitalPhoneNumber | null> {
  const all = await getHospitalPhoneNumbersByCode(hospitalCode);

  const exact = all.find((item) => item.specialtyKey === specialtyKey);
  if (exact) return exact;

  const main = all.find((item) => item.specialtyKey === "main");
  if (main) return main;

  return null;
}
