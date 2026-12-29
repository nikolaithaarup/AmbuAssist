import { getIntentForRegionCategory } from "../../domain/destination/categoryRouting";
import { GENERATED_REGION_MAPS } from "./data/generated/visitationData";
import { needsSiteConfirmation } from "./sourceReview";
import type { HospitalCode, Kommune, RegionCategory } from "./types";

test("the 43 earlier hospital codes in the October 2026 comparison require site confirmation", () => {
  const counts: Record<string, number> = {};
  let inspected = 0;
  for (const [area, map] of Object.entries(GENERATED_REGION_MAPS)) {
    for (const [geography, row] of Object.entries(map)) {
      for (const [category, code] of Object.entries(row)) {
        inspected++;
        const intent = getIntentForRegionCategory(category as RegionCategory);
        if (!needsSiteConfirmation(intent, code as HospitalCode, geography as Kommune)) continue;
        const key = [area, category, code].join("/");
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
  }
  expect(inspected).toBe(1599);
  expect(counts).toEqual({
    "nord/reumatologi/NOH": 8,
    "midt/billeddiagnostik/HEH": 1,
    "byen/reumatologi/FRH": 7,
    "byen/billeddiagnostik/BBH": 1,
    "syd/neurologi_ekskl_apopleksi/GLO": 13,
    "syd/apopleksi_ekskl_trombolyse/GLO": 13,
  });
});

test("uses the displayed result for street matches and remote or cached sources", () => {
  expect(needsSiteConfirmation("reumatologi", "FRH", "")).toBe(true);
  expect(needsSiteConfirmation("neurologi_ekskl_apopleksi", "GLO", "")).toBe(true);
  expect(needsSiteConfirmation("billeddiagnostik", "HEH", "Rudersdal (Birkerød)")).toBe(true);
  expect(needsSiteConfirmation("billeddiagnostik", "HEH", "Rudersdal (Søllerød)")).toBe(false);
  expect(needsSiteConfirmation("billeddiagnostik", "BBH", "Brønshøj/Husum")).toBe(true);
  expect(needsSiteConfirmation("reumatologi", "BBH", "Brønshøj/Husum")).toBe(false);
  expect(needsSiteConfirmation("skadestue", "FRH", "Frederiksberg")).toBe(false);
});
