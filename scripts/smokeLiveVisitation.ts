/**
 * Opt-in smoke test of the deployed same-origin DAR endpoint. Only reviewed
 * public test locations are permitted as input; never use incident locations.
 * Expected clinical areas and destinations must be reviewed independently.
 */
import fs from "node:fs";
import { z } from "zod";
import { deriveAutomaticRoutingStrategy, getCanonicalRoutingRows } from "../src/domain/destination/automaticRouting";
import { norm } from "../src/domain/destination/routing";
import { resolveHospitalCode } from "../src/domain/destination/resolution";
import { parseHouseNumber } from "../src/domain/destination/address";
import { BYEN_MAP, BYEN_STREET_ALIASES, STREET_SAMPLE } from "../src/features/destination/data/byen";
import { REGION_BYEN_MAP } from "../src/features/destination/data/regionByen";
import { REGION_MIDT_MAP } from "../src/features/destination/data/regionMidt";
import { REGION_NORD_MAP } from "../src/features/destination/data/regionNord";
import { REGION_SYD_MAP } from "../src/features/destination/data/regionSyd";

const fixtureSchema = z.object({
  label: z.string().min(1),
  latitude: z.number().min(54.4).max(58),
  longitude: z.number().min(7.5).max(15.5),
  street: z.string().min(1),
  houseNumber: z.string().regex(/^[1-9]\d{0,3}[A-ZÆØÅ]?$/iu),
  postcode: z.string().regex(/^\d{4}$/u),
  municipalityCode: z.string().regex(/^\d{4}$/u),
  expectedArea: z.enum(["byen", "region"]),
  expectedGeography: z.string().min(1),
  expectedSkadestue: z.string().min(1),
  darSource: z.string().min(1),
  visitationSource: z.string().min(1),
  reviewedBy: z.string().min(1),
});
const candidateSchema = z.object({
  street: z.string(),
  streetNumber: z.string(),
  postalCode: z.string(),
  city: z.string(),
  municipalityCode: z.string(),
  distanceMeters: z.number().min(0).max(100),
});
const rows = getCanonicalRoutingRows(STREET_SAMPLE, STREET_SAMPLE);
const regionalMap = { ...REGION_NORD_MAP, ...REGION_MIDT_MAP, ...REGION_SYD_MAP, ...REGION_BYEN_MAP };

async function main() {
  const [baseUrl, input] = process.argv.slice(2);
  if (!baseUrl || !input) throw new Error(
    "Usage: npm run visitation:smoke-live -- https://ambuassist.synapsestudio.dk <reviewed-public-fixtures.json>",
  );
  const url = new URL(baseUrl);
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash)
    throw new Error("Provide an HTTPS deployment origin, without credentials or paths.");
  const fixtures = z.array(fixtureSchema).min(1).max(100).parse(JSON.parse(fs.readFileSync(input, "utf8")));
  let failed = 0;
  const seen = new Set<string>();
  for (const f of fixtures) {
    if (seen.has(f.label)) throw new Error("Duplicate fixture label: " + f.label);
    seen.add(f.label);
    try {
      const response = await fetch(new URL("/api/destination-geocode", url), {
        method: "POST",
        headers: { Origin: url.origin, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ latitude: f.latitude, longitude: f.longitude }),
        redirect: "error", signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) throw new Error("Geocoder HTTP " + response.status);
      const payload = z.object({ addresses: z.array(z.unknown()).max(5) }).parse(await response.json());
      const candidates = payload.addresses.flatMap(raw => {
        const parsed = candidateSchema.safeParse(raw);
        return parsed.success ? [parsed.data] : [];
      });
      const address = candidates.find(a =>
        norm(a.street) === norm(f.street) &&
        norm(a.streetNumber) === norm(f.houseNumber) &&
        a.postalCode === f.postcode && a.municipalityCode === f.municipalityCode,
      );
      if (!address) throw new Error("Expected DAR address missing from nearby candidates");
      const route = deriveAutomaticRoutingStrategy({
        street: address.street, city: address.city, postcode: address.postalCode,
        houseNumber: parseHouseNumber(address.streetNumber).number,
        municipalityCode: address.municipalityCode,
      }, rows, BYEN_STREET_ALIASES);
      if (route.area === "unresolved") throw new Error("Unresolved: " + route.reason);
      if (route.area !== f.expectedArea) throw new Error("Wrong routing area: " + route.area);
      const geography = route.area === "region" ? route.kommune :
        route.source === "postal_district_fallback" ? route.officialBydel :
        route.route.status === "single" ? route.route.officialBydel : null;
      if (geography !== f.expectedGeography) throw new Error("Wrong geography: " + geography);
      const hospital = route.area === "region"
        ? resolveHospitalCode({ area: "region", kommune: route.kommune, category: "akutmodtagelse", map: regionalMap })
        : route.source === "postal_district_fallback"
          ? resolveHospitalCode({ area: "byen", bydel: route.officialBydel, category: "hospital", map: BYEN_MAP })
          : route.route.status === "single"
            ? resolveHospitalCode({ area: "byen", bydel: route.route.officialBydel, category: "hospital", map: BYEN_MAP }) : null;
      if (hospital !== f.expectedSkadestue) throw new Error("Wrong Skadestue: " + hospital);
      console.log("PASS " + f.label);
    } catch (error) {
      failed++;
      console.error("FAIL " + f.label + ": " + (error instanceof Error ? error.message : "unknown failure"));
    }
    // Avoid flooding the upstream address register.
    await new Promise(resolve => setTimeout(resolve, 750));
  }
  console.log(`${fixtures.length - failed}/${fixtures.length} reviewed fixtures passed. This exercises the live geocoder with the local checkout's routing data; it does not verify the deployed UI or downloaded matrix.`);
  if (failed) process.exitCode = 1;
}
main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
