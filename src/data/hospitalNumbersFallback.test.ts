import {
  HOSPITAL_MAIN_NUMBER_FALLBACK,
  HOSPITAL_PHONE_FALLBACK,
} from "./hospitalNumbersFallback";

test("legacy main entries have unique hospital IDs and valid syntax only", () => {
  expect(new Set(HOSPITAL_MAIN_NUMBER_FALLBACK.map(([code]) => code)).size).toBe(
    HOSPITAL_MAIN_NUMBER_FALLBACK.length,
  );
  for (const [, , phone] of HOSPITAL_MAIN_NUMBER_FALLBACK) {
    expect(phone).toMatch(/^\+45\d{8}$/);
  }
});

test("every historical record has a unique ID and valid syntax only", () => {
  expect(HOSPITAL_PHONE_FALLBACK.length).toBeGreaterThan(
    HOSPITAL_MAIN_NUMBER_FALLBACK.length,
  );
  expect(new Set(HOSPITAL_PHONE_FALLBACK.map((item) => item.id)).size).toBe(
    HOSPITAL_PHONE_FALLBACK.length,
  );
  for (const item of HOSPITAL_PHONE_FALLBACK) {
    expect(item.phone).toMatch(/^\+45\d{8}$/);
    expect(item.hospitalCode).toMatch(/^[A-Z]{2,3}$/);
    expect(item.specialtyKey).not.toBe("");
  }
});
