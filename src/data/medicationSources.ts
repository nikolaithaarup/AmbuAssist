// Metadata transcribed from the linked copies on 29 December 2026. A scheduled
// review date does not say whether a newer local instruction is in force.
const checked = "2026-12-29";

function copy(id: string, da: string, en: string, driveId: string, version: number, effective: string, review: string) {
  const url = "https://drive.google.com/file/d/" + driveId + "/view?usp=sharing";
  const overdue = review < checked;
  return {
    id,
    title: { da: da + " – medicininstruks", en: en + " – medication instruction" },
    subtitle: {
      da: `Region Hovedstaden · Kopi af version ${version} fra ${effective}. Planlagt revision ${review}.` +
        (overdue ? " Revisionsdatoen er passeret. Kontrollér den gældende instruks." : ""),
      en: `Capital Region · Copy of version ${version} dated ${effective}. Scheduled review ${review}.` +
        (overdue ? " Review date has passed. Check the current instruction." : ""),
    },
    url: { da: url, en: url },
  };
}

export const MEDICATION_COPIES = [
  copy("1", "Adrenalin", "Adrenaline", "16c6SlduR87W5q6HYHIeDN5YHq_66QeI1", 18, "2025-09-24", "2027-09-24"),
  copy("2", "Amiodaron", "Amiodarone", "1XRcxE4FfTeQi-GhOVi-AnuMfSOMeBpve", 14, "2025-10-02", "2027-10-02"),
  copy("3", "Fentanyl", "Fentanyl", "1nOvdom_I7opEDVIJNyBIlOFekYNTBrve", 16, "2026-01-06", "2029-01-05"),
  copy("4", "Heparin", "Heparin", "11oxmBDzYN_dMW1QNT2FM8Hp63pnTSH2W", 9, "2022-05-12", "2024-05-10"),
  copy("5", "S-ketamin", "S-ketamine", "1qs-4YA5GqsrKTkKI2alWHGTk_4O4dH5W", 2, "2024-10-01", "2026-10-01"),
];
