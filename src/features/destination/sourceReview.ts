import type { DestinationCategoryIntent } from "../../domain/destination/categoryRouting";
import type { HospitalCode, Kommune } from "./types";

// Presentation only. These are the earlier codes identified by the comparison
// in docs/REGIONAL_SOURCES_2027.md. Check the actual result even for a cached
// or remote map. Never infer a different physical site from a referral table.
export function needsSiteConfirmation(
  category: DestinationCategoryIntent,
  code: HospitalCode,
  municipality: Kommune | "",
) {
  switch (category) {
    case "reumatologi":
      return code === "NOH" || code === "FRH";
    case "billeddiagnostik":
      return (municipality === "Rudersdal (Birkerød)" && code === "HEH")
        || (municipality === "Brønshøj/Husum" && code === "BBH");
    case "neurologi_ekskl_apopleksi":
    case "apopleksi_ekskl_trombolyse":
      return code === "GLO";
    default:
      return false;
  }
}

// Sundhed.dk lists this line for the psychiatric emergency department.
// Do not substitute a public ward number for a prehospital contact.
export function hasConflictingContact(item: {
  hospitalCode: string;
  specialtyKey: string;
  id: string;
  phone: string;
}) {
  return item.hospitalCode === "BBH"
    && (item.id === "BBH_neuro" || item.specialtyKey === "neurology")
    && /^(?:45|0045)?38647360$/.test(item.phone.replace(/\D/g, ""));
}
