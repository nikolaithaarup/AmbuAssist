import AsyncStorage from "@react-native-async-storage/async-storage";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../lib/firebase";
import { NEW_SUPPORT_NUMBERS, SUPPORT_NUMBERS_FALLBACK } from "../data/supportNumbersFallback";
import {
  parseSupportNumbersPayload,
  prepareSupportNumbers,
  resolveSupportNumbersUpdate,
  type SupportNumber,
} from "./supportNumbersSchema";

export type { SupportNumber } from "./supportNumbersSchema";

const CACHE_KEY = "ambuassist_support_numbers_v1";

const BUNDLED_SUPPORT_NUMBERS: SupportNumber[] = SUPPORT_NUMBERS_FALLBACK;

// Ship only these new contacts until the backend seed is applied. Explicit remote
// records (including inactive ones) take precedence; do not duplicate phone numbers.
function withNewContacts(numbers: SupportNumber[]): SupportNumber[] {
  const canonicalPhone = (phone: string) => phone.replace(/\D/g, "").replace(/^45(?=\d{8}$)/, "");
  const ids = new Set(numbers.map(item => item.id));
  const phones = new Set(numbers.map(item => canonicalPhone(item.phone)));
  return [...numbers, ...NEW_SUPPORT_NUMBERS.filter(item => !ids.has(item.id) && !phones.has(canonicalPhone(item.phone)))];
}

function safeParseCached(value: string | null): SupportNumber[] | null {
  if (!value) return null;

  try {
    return parseSupportNumbersPayload(JSON.parse(value));
  } catch {
    return null;
  }
}

export async function getSupportNumbers(onSource?: (source: "remote" | "offline") => void): Promise<SupportNumber[]> {
  let cached: SupportNumber[] | null = null;

  try {
    cached = safeParseCached(await AsyncStorage.getItem(CACHE_KEY));
  } catch (error) {
    console.log("Could not load cached support numbers:", error);
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const snapshot = await Promise.race([getDocs(collection(db, "support_numbers")), new Promise<never>((_,reject) => {timer = setTimeout(()=>reject(new Error("SUPPORT_TIMEOUT")),5000);})]);
    if (snapshot.metadata?.fromCache) throw new Error("SUPPORT_OFFLINE");
    const remotePayload = snapshot.docs.map((supportDoc) => {
      const raw = supportDoc.data();
      const inactive = raw.active === false || raw.deleted === true || raw.tombstone === true || raw.tombstoned === true || raw.inactive === true || !!raw.deletedAt || (raw.status && raw.status !== "active");
      if (inactive) {
        const previous = cached?.find(row => row.id === supportDoc.id) ?? BUNDLED_SUPPORT_NUMBERS.find(row => row.id === supportDoc.id);
        // A tombstone may contain only an ID. Keep the inactive marker even if
        // names/phone were deleted, so the bundled entry cannot reappear.
        return { ...previous, ...raw, id: supportDoc.id, nameDa: raw.nameDa ?? previous?.nameDa ?? supportDoc.id, nameEn: raw.nameEn ?? previous?.nameEn ?? supportDoc.id, phone: raw.phone ?? previous?.phone ?? "inactive", active:false };
      }
      return { ...raw, id: supportDoc.id };
    });
    const validatedRemote = parseSupportNumbersPayload(remotePayload);
    // Previously known inactive records continue to suppress seeded fallbacks
    // if later deleted entirely. A new explicit remote record can reactivate it.
    const knownInactive = cached?.filter(row => row.active === false && !remotePayload.some(item => item.id === row.id)) ?? [];
    const update = resolveSupportNumbersUpdate(
      validatedRemote ? withNewContacts([...validatedRemote, ...knownInactive]) : remotePayload,
      cached ? withNewContacts(cached) : null,
      BUNDLED_SUPPORT_NUMBERS,
    );

    if (!update.dataToCache) {
      onSource?.("offline");
      console.log("Could not use backend support numbers: validation failed");
      return update.data;
    }

    try {
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(update.dataToCache));
    } catch (error) {
      console.log("Could not cache support numbers:", error);
    }

    onSource?.("remote");
    return update.data;
  } catch (error) {
    onSource?.("offline");
    console.log("Could not load backend support numbers:", error);
    return prepareSupportNumbers(cached ? withNewContacts(cached) : BUNDLED_SUPPORT_NUMBERS);
  } finally { if (timer !== undefined) clearTimeout(timer); }
}
