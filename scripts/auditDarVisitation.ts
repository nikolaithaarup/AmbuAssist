/**
 * Read-only coverage analysis of an externally exported, normalized DAR
 * Husnummer dataset. Does not change the clinical ledger or upload addresses.
 * See docs/visitation-release-validation.md for input contract and limitations.
 */
import fs from "node:fs";
import readline from "node:readline";
import { z } from "zod";
import { deriveAutomaticRoutingStrategy, getCanonicalRoutingRows } from "../src/domain/destination/automaticRouting";
import { norm } from "../src/domain/destination/routing";
import { resolveHospitalCode } from "../src/domain/destination/resolution";
import { BYEN_MAP, BYEN_STREET_ALIASES, STREET_SAMPLE } from "../src/features/destination/data/byen";
import { REGION_BYEN_MAP } from "../src/features/destination/data/regionByen";
import { REGION_MIDT_MAP } from "../src/features/destination/data/regionMidt";
import { REGION_NORD_MAP } from "../src/features/destination/data/regionNord";
import { REGION_SYD_MAP } from "../src/features/destination/data/regionSyd";

const municipalityCodes = [
  "0101","0147","0151","0153","0155","0157","0159","0161","0163","0165",
  "0167","0169","0173","0175","0183","0185","0187","0190","0201","0210",
  "0217","0219","0223","0230","0240","0250","0260","0270","0400",
] as const;
const knownCodes = new Set<string>(municipalityCodes);
const schema = z.object({
  street: z.string().trim().min(1),
  houseNumber: z.string().regex(/^[1-9]\d{0,3}[A-ZÆØÅ]?$/iu),
  postcode: z.string().regex(/^\d{4}$/u),
  city: z.string().trim().min(1),
  municipalityCode: z.string().regex(/^\d{4}$/u),
  district: z.string().optional(),
  subregion: z.string().optional(),
});
const rows = getCanonicalRoutingRows(STREET_SAMPLE, STREET_SAMPLE);
const regionalMap = { ...REGION_NORD_MAP, ...REGION_MIDT_MAP, ...REGION_SYD_MAP, ...REGION_BYEN_MAP };
// Index street groups, since a full DAR export can contain hundreds of thousands
// of address points. Preserve all rules and the alias resolution semantics.
const indexed = new Map<string, typeof rows>();
for (const row of rows) {
  const key = norm(row.street);
  const group = indexed.get(key);
  if (group) group.push(row); else indexed.set(key, [row]);
}

async function main() {
  const [input, output] = process.argv.slice(2);
  if (!input || !output || input === output) throw new Error(
    "Usage: npm run visitation:audit-dar -- <normalized-dar.jsonl> <report.json>",
  );
  const summary = new Map<string, { addresses: number; resolved: number; unresolved: number }>();
  const issues = new Map<string, { municipalityCode: string; postcode: string; city: string; street: string; reason: string; count: number }>();
  const strategies = new Map<string, number>();
  let total = 0, outsideRegion = 0, invalid = 0, resolved = 0;
  let inputLine = 0;
  for await (const line of readline.createInterface({ input: fs.createReadStream(input), crlfDelay: Infinity })) {
    inputLine++;
    if (!line.trim()) continue;
    let value: unknown;
    try { value = JSON.parse(line); } catch { invalid++; continue; }
    const result = schema.safeParse(value);
    if (!result.success) { invalid++; continue; }
    const a = result.data;
    if (!knownCodes.has(a.municipalityCode)) { outsideRegion++; continue; }
    total++;
    const stats = summary.get(a.municipalityCode) ?? { addresses: 0, resolved: 0, unresolved: 0 };
    stats.addresses++;
    summary.set(a.municipalityCode, stats);
    const key = norm(a.street);
    const group = indexed.get(BYEN_STREET_ALIASES[key] ?? key) ?? [];
    const route = deriveAutomaticRoutingStrategy({
      ...a, houseNumber: Number.parseInt(a.houseNumber, 10),
    }, group, BYEN_STREET_ALIASES);
    let issue: string | null = null;
    if (route.area === "unresolved") issue = route.reason;
    else if (route.area === "byen" && route.source === "street" && route.route.status !== "single") issue = route.route.status;
    else {
      const code = route.area === "region"
        ? resolveHospitalCode({ area: "region", kommune: route.kommune, category: "akutmodtagelse", map: regionalMap })
        : route.source === "postal_district_fallback"
          ? resolveHospitalCode({ area: "byen", bydel: route.officialBydel, category: "hospital", map: BYEN_MAP })
          : route.route.status === "single"
            ? resolveHospitalCode({ area: "byen", bydel: route.route.officialBydel, category: "hospital", map: BYEN_MAP })
            : null;
      if (!code || code === "UNKNOWN") issue = "missing_skadestue_assignment";
      else {
        const strategy = route.area === "region" ? "region" : route.source;
        strategies.set(strategy, (strategies.get(strategy) ?? 0) + 1);
      }
    }
    if (issue) {
      stats.unresolved++;
      const id = JSON.stringify([a.municipalityCode, a.postcode, a.city, a.street, issue]);
      const old = issues.get(id);
      if (old) old.count++;
      else issues.set(id, { municipalityCode: a.municipalityCode, postcode: a.postcode, city: a.city, street: a.street, reason: issue, count: 1 });
    } else { stats.resolved++; resolved++; }
  }
  const missingMunicipalities = municipalityCodes.filter(code => !summary.has(code));
  const report = {
    generatedAt: new Date().toISOString(),
    interpretation: "Resolution coverage only, not independent verification of clinical correctness. Unresolved streets need official review; never auto-fill from this report.",
    inputLines: inputLine, invalid, outsideRegion, addressesInRegion: total, resolved,
    unresolved: total - resolved,
    resolutionPercent: total ? Math.round(resolved / total * 10000) / 100 : null,
    missingMunicipalities,
    municipalities: Object.fromEntries([...summary.entries()].sort()),
    strategies: Object.fromEntries(strategies),
    issues: [...issues.values()].sort((a,b) => b.count - a.count || a.street.localeCompare(b.street, "da")),
  };
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  console.log(JSON.stringify({ addressesInRegion: total, resolved, unresolved: total-resolved, invalid, missingMunicipalities, report: output }));
  // A partial/invalid export is not a successful coverage audit. Unresolved
  // entries also deliberately fail the gate until reviewed.
  if (!total || invalid || missingMunicipalities.length || resolved !== total) process.exitCode = 1;
}
main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
