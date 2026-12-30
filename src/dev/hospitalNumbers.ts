import { collection, getDocsFromServer, query, where } from "firebase/firestore";
import { db } from "../lib/firebase";
import { BUNDLED_HOSPITAL_PHONE_NUMBERS, type HospitalPhoneData } from "../data/hospitalPhoneData";
import { hasConflictingContact } from "../features/destination/sourceReview";
import { readDirectory, verifyActiveContact } from "../services/operationalContacts";

export type HospitalPhoneNumber = HospitalPhoneData & {
  active: true;
  updatedAt?: string;
  source: string;
  scope: string;
  effectiveFrom?: string;
  effectiveUntil?: string;
};

export async function getHospitalPhoneNumbersByCode(
  hospitalCode: string,
): Promise<HospitalPhoneNumber[]> {
  const known = BUNDLED_HOSPITAL_PHONE_NUMBERS.filter(item => item.hospitalCode === hospitalCode);
  if (!known.length) return [];
  try {
    const q = query(collection(db, "hospital_numbers"), where("hospitalCode", "==", hospitalCode));
    const snap = await readDirectory(getDocsFromServer(q));
    const raw = snap.docs.map(row => ({ id: row.id, data: row.data() }));
    const rows: HospitalPhoneNumber[] = [];
    for (const { id, data } of raw) {
      const expected = known.find(item => item.id === id);
      if (!expected || data.hospitalCode !== hospitalCode ||
          data.specialtyKey !== expected.specialtyKey || data.hospitalName !== expected.hospitalName ||
          data.displayNameDa !== expected.displayNameDa || data.displayNameEn !== expected.displayNameEn ||
          (data.id !== undefined && data.id !== id) || hasConflictingContact(expected) ||
          raw.some(item => item.id !== id && item.data.specialtyKey === expected.specialtyKey)) continue;
      const verified = verifyActiveContact(id, hospitalCode + ":" + expected.specialtyKey, data);
      if (verified && expected.phone === verified.phone) rows.push({ ...expected, ...verified });
    }
    return rows;
  } catch {
    // Network failure cannot establish that a line is still active.
    return [];
  }
}

export async function getHospitalPhoneNumber(
  hospitalCode: string,
  specialtyKey: string,
): Promise<HospitalPhoneNumber | null> {
  const all = await getHospitalPhoneNumbersByCode(hospitalCode);
  return all.find(item => item.specialtyKey === specialtyKey) ??
    all.find(item => item.specialtyKey === "main") ?? null;
}
