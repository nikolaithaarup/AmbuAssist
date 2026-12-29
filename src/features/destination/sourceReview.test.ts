import { resolveHospitalCode, resolveHospitalRoute } from "../../domain/destination/resolution";
import type { DestinationResolutionInput } from "../../domain/destination/resolution";
import { BYEN_MAP } from "./data/byen";
import { GENERATED_REGION_MAPS } from "./data/generated/visitationData";
import type { Bydel, ByenCategory, HospitalCode, Kommune, RegionCategory } from "./types";

function expectHeld(input: DestinationResolutionInput) {
  expect(resolveHospitalRoute(input)).toEqual({ status: "verification_required" });
  expect(resolveHospitalCode(input)).toBe("UNKNOWN");
}

test("hold only the 43 reviewed regional cells, even after a cached or remote code change", () => {
  const counts: Record<string, number> = {};
  let inspected = 0;
  for (const [area, map] of Object.entries(GENERATED_REGION_MAPS)) {
    for (const [geography, row] of Object.entries(map)) {
      for (const [key, code] of Object.entries(row)) {
        inspected++;
        const kommune = geography as Kommune;
        const category = key as RegionCategory;
        const input = { area: "region", kommune, category, map } as const;
        const disputed = (category === "reumatologi" && (area === "nord" || (area === "byen" && kommune !== "Bornholm")))
          || (category === "billeddiagnostik" && ["Brønshøj/Husum", "Rudersdal (Birkerød)"].includes(kommune))
          || (area === "syd" && ["neurologi_ekskl_apopleksi", "apopleksi_ekskl_trombolyse"].includes(category));
        if (!disputed) {
          expect(resolveHospitalCode(input)).toBe(code);
          continue;
        }
        expectHeld(input);
        for (const replacement of ["BBH", "GLO", "HVH", "FRH", "NOH", "UNKNOWN"] as const) {
          expectHeld({ ...input, map: { [kommune]: { [category]: replacement } } });
        }
        const label = [area, category, code].join("/");
        counts[label] = (counts[label] ?? 0) + 1;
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

test("hold the same street-based results previously flagged by the source audit", () => {
  let inspected = 0;
  let held = 0;
  for (const [district, row] of Object.entries(BYEN_MAP)) {
    for (const [key, code] of Object.entries(row)) {
      inspected++;
      const bydel = district as Bydel;
      const category = key as ByenCategory;
      const input = { area: "byen", bydel, category, map: BYEN_MAP } as const;
      const disputed = (category === "reumatologi" && code === "FRH")
        || (["neuro_almen", "neuro_apopleksi"].includes(category) && code === "GLO");
      if (!disputed) {
        expect(resolveHospitalCode(input)).toBe(code);
        continue;
      }
      held++;
      expectHeld(input);
      const replacement: HospitalCode = code === "GLO" ? "HVH" : "BBH";
      expectHeld({ ...input, map: { [bydel]: { [category]: replacement } } });
    }
  }
  expect(inspected).toBe(165);
  expect(held).toBe(19);
});
