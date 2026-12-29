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

export async function getSupportNumbers(): Promise<SupportNumber[]> {
  let cached: SupportNumber[] | null = null;

  try {
    cached = safeParseCached(await AsyncStorage.getItem(CACHE_KEY));
  } catch (error) {
    console.log("Could not load cached support numbers:", error);
  }

  try {
    const snapshot = await getDocs(collection(db, "support_numbers"));
    // A cold Firestore cache can return an empty query while offline. It says
    // nothing about whether records were disabled on the server.
    if (snapshot.metadata?.fromCache && snapshot.docs.length === 0) {
      return prepareSupportNumbers(cached ? withNewContacts(cached) : BUNDLED_SUPPORT_NUMBERS);
    }
    const remotePayload = snapshot.docs.map((supportDoc) => ({
      id: supportDoc.id,
      ...supportDoc.data(),
    }));
    const validatedRemote = parseSupportNumbersPayload(remotePayload);
    const update = resolveSupportNumbersUpdate(
      validatedRemote ? withNewContacts(validatedRemote) : remotePayload,
      cached ? withNewContacts(cached) : null,
      BUNDLED_SUPPORT_NUMBERS,
    );

    if (!update.dataToCache) {
      console.log("Could not use backend support numbers: validation failed");
      return update.data;
    }

    try {
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(update.dataToCache));
    } catch (error) {
      console.log("Could not cache support numbers:", error);
    }

    return update.data;
  } catch (error) {
    console.log("Could not load backend support numbers:", error);
    return prepareSupportNumbers(cached ? withNewContacts(cached) : BUNDLED_SUPPORT_NUMBERS);
  }
}
