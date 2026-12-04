import fs from "node:fs";
import path from "node:path";
import { BYEN_MAP, BYEN_CATEGORIES, BYEN_STREET_ALIASES, STREET_SAMPLE } from "./byen";
import { REGION_BYEN_MAP } from "./regionByen";
import { REGION_MIDT_MAP } from "./regionMidt";
import { REGION_NORD_MAP } from "./regionNord";
import { REGION_SYD_MAP } from "./regionSyd";
import { getCanonicalRoutingRows } from "../../../domain/destination/automaticRouting";
import { resolveStreetRoute, norm } from "../../../domain/destination/routing";
import { resolveHospitalCode } from "../../../domain/destination/resolution";
import type { Bydel, Kommune, RegionCategory } from "../../../domain/destination/types";
import type { RegionenLedgerRecord } from "../../../../scripts/visitationLedgerModel";

const regionalMap = { ...REGION_NORD_MAP, ...REGION_MIDT_MAP, ...REGION_SYD_MAP, ...REGION_BYEN_MAP };
const rows = getCanonicalRoutingRows(STREET_SAMPLE, STREET_SAMPLE);
const officialRegionCells = JSON.parse(fs.readFileSync(
  path.join(process.cwd(), "docs/visitation-review/regionen-ledger.json"), "utf8",
)) as RegionenLedgerRecord[];

describe("release coverage of runtime visitation data", () => {
  test("every reviewed Regionen cell resolves through the actual merged runtime matrix", () => {
    expect(officialRegionCells).toHaveLength(1599);
    expect(Object.keys(regionalMap)).toHaveLength(41);
    const mismatches: string[] = [];
    for (const cell of officialRegionCells) {
      const expected = cell.officialDestinations.join("_");
      const actual = resolveHospitalCode({
        area: "region", kommune: cell.geography as Kommune,
        category: cell.category as RegionCategory, map: regionalMap,
      });
      if (expected !== actual) mismatches.push(`${cell.geography} / ${cell.category}: ${expected} != ${actual}`);
    }
    expect(mismatches).toEqual([]);
  });

  test("all reviewed street rules have a reachable runtime match or an explicit unresolved status", () => {
    const groups = new Map<string, typeof rows>();
    for (const row of rows) {
      const key = norm(row.street);
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    const mismatches: string[] = [];
    for (const group of groups.values()) {
      if (group.some(row => row.unresolvedReason)) {
        const route = resolveStreetRoute(rows, group[0].street, "", undefined, undefined, BYEN_STREET_ALIASES);
        if (route.status !== "still_ambiguous") mismatches.push(`${group[0].street}: expected explicit ambiguity`);
        continue;
      }
      for (const row of group) {
        const lower = row.from ?? 1;
        const upper = row.to ?? Math.max(lower + 2, 100);
        const first = row.side && lower % 2 !== (row.side === "odd" ? 1 : 0) ? lower + 1 : lower;
        const last = row.side && upper % 2 !== (row.side === "odd" ? 1 : 0) ? upper - 1 : upper;
        if (first > last) { mismatches.push(`${row.street}: impossible range/parity`); continue; }
        for (const number of new Set([first, last])) {
          for (const postcode of row.postalCodes?.length ? row.postalCodes : [undefined]) {
            const route = resolveStreetRoute(rows, row.street, "", number, postcode, BYEN_STREET_ALIASES);
            if (route.status !== "single" || route.officialBydel !== row.bydel) {
              // Supplemental rows use the short district label; normalize below.
              const expected = row.bydel === "Valby" ? "Valby (2500)" : row.bydel;
              if (route.status !== "single" || route.officialBydel !== expected)
                mismatches.push(`${row.street} ${number} ${postcode ?? ""}: expected ${expected}, got ${route.status}`);
            }
          }
        }
      }
    }
    expect(rows.length).toBeGreaterThanOrEqual(1795);
    expect(mismatches).toEqual([]);
  });

  test("all 165 Byen matrix cells survive the actual resolver, including explicit UNKNOWN", () => {
    expect(Object.keys(BYEN_MAP)).toHaveLength(15);
    expect(BYEN_CATEGORIES).toHaveLength(11);
    for (const district of Object.keys(BYEN_MAP) as Bydel[]) {
      for (const { key } of BYEN_CATEGORIES) {
        expect(BYEN_MAP[district][key]).toBeDefined();
        expect(resolveHospitalCode({ area: "byen", bydel: district, category: key, map: BYEN_MAP }))
          .toBe(BYEN_MAP[district][key]);
      }
    }
  });
});
