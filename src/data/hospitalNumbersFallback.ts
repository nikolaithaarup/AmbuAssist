import { BUNDLED_HOSPITAL_PHONE_NUMBERS } from "./hospitalPhoneData";

/** Historical seed for reconciliation only. Never establishes a live contact. */
export const HOSPITAL_PHONE_FALLBACK = BUNDLED_HOSPITAL_PHONE_NUMBERS;

/** Legacy main labels for structural checks. Includes disputed lines. */
export const HOSPITAL_MAIN_NUMBER_FALLBACK = HOSPITAL_PHONE_FALLBACK
  .filter((item) => item.specialtyKey === "main")
  .map((item) => [item.hospitalCode, item.hospitalName, item.phone] as const);
