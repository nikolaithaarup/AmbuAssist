import { collection, getDocsFromServer } from "firebase/firestore";
import { db } from "../lib/firebase";
import { SUPPORT_NUMBERS_FALLBACK } from "../data/supportNumbersFallback";
import { parseSupportNumbersPayload, prepareSupportNumbers, type SupportNumber } from "./supportNumbersSchema";
import { readDirectory, verifyActiveContact } from "./operationalContacts";

export type { SupportNumber } from "./supportNumbersSchema";

export async function getSupportNumbers(): Promise<SupportNumber[]> {
  try {
    const snapshot = await readDirectory(getDocsFromServer(collection(db, "support_numbers")));
    const rows = snapshot.docs.flatMap(row => {
      const raw = row.data();
      const entry = SUPPORT_NUMBERS_FALLBACK.find(item => item.id === row.id);
      if (!entry || raw.nameDa !== entry.nameDa || raw.nameEn !== entry.nameEn ||
          (raw.id !== undefined && raw.id !== row.id)) return [];
      const active = verifyActiveContact(row.id, "support:" + row.id, raw);
      return active && active.phone === entry.phone
        ? [{ ...entry, ...active }] : [];
    });
    return prepareSupportNumbers(parseSupportNumbersPayload(rows) ?? []);
  } catch {
    return [];
  }
}
