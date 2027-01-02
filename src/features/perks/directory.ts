import { z } from "zod";
import { copenhagenDay } from "../../lib/copenhagen";

export { copenhagenDay };

export const categories = {
  coffee: ["Kaffe & bageri", "Coffee & bakery", "kaffebar bager brød bagværk morgenmad croissant"],
  burger: ["Burger & grill", "Burger & grill", "burgere grillbar hamburger"],
  kebab: [
    "Dürüm & kebab",
    "Dürüm & kebab",
    "durum durumrulle kebab kebap kebabbar shawarma shawerma pita falafel",
  ],
  pizza: ["Pizza", "Pizza", "pizzeria pizzaria"],
  cafe: ["Café & restaurant", "Café & restaurant", "cafeer restauranter frokost spisested"],
  other: ["Øvrige", "Other", "andet"],
} as const;
export const areas = {
  hvidovre: ["Avedøre/Hvidovre", "avedoere avedore hvidovre hospital"],
  frederiksberg: ["Frederiksberg", "frb frederiksberg hospital"],
  ballerup: ["Ballerup", ""],
  roedovre: ["Rødovre", "roedovre rodovre"],
  taastrup: ["Taastrup", "tåstrup hoje taastrup høje-taastrup"],
  bispebjerg: ["Bispebjerg", "bbh bispebjerg hospital"],
  herlev: ["Herlev", "herlev hospital"],
  rh: ["Rigshospitalet", "rh riget rigs hospitalet osterbro østerbro"],
  glostrup: ["Glostrup", "glostrup hospital"],
  amager: ["Amager", "amager hospital"],
  hilleroed: ["Hillerød", "hilleroed hillerod nordsjælland nordsjaelland"],
  other: ["Andet område", "other area"],
} as const;

export type Category = keyof typeof categories;
export type Area = keyof typeof areas;
export type Language = "da" | "en";
export const areaName = (area: Area, lang: Language) =>
  area === "other" && lang === "en" ? "Other area" : areas[area][0];
export const categoryName = (category: Category, lang: Language) =>
  categories[category][lang === "da" ? 0 : 1];

const id = z.string().regex(/^(?!demo-)[a-z0-9][a-z0-9-]*$/);
const text = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .regex(/^[^@]+$/);
const date = z.iso.date();
const publicWebsite = z.url({ protocol: /^https$/ }).refine((url) => !url.includes("@"));
const publicBusinessPhone = z.string().regex(/^\+45[0-9]{8}$/);
const terms = z.strictObject({
  id,
  area: z.enum(Object.keys(areas) as Area[]),
  address: text,
  offer: text,
  scope: text,
  instructions: text,
  feedbackRevision: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  purchase: text,
  restrictions: text.optional(),
  hours: text.optional(),
  website: publicWebsite.optional(),
  phone: publicBusinessPhone.optional(),
  confirmedOn: date.optional(),
  startsOn: date.optional(),
  endsOn: date.optional(),
  point: z
    .strictObject({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      verified: z.literal(true),
    })
    .optional(),
});
export const crewNotice = "Erfaret af ambulancepersonale – skriftlig bekræftelse afventes. Spørg personalet inden køb.";
export const crewReportNotice = "Oplyst af ambulancepersonale – skriftlig bekræftelse afventes. Spørg personalet inden køb.";

const merchantRecord = terms.extend({
  status: z.enum(["draft", "pending", "confirmed", "expired", "withdrawn"]),
  approved: z.boolean(),
  listingApproved: z.boolean(),
  verified: z.boolean(),
});
// This is an independently reviewed, branch-specific observation. Negative
// merchant flags are mandatory. A pending merchant submission never qualifies.
const crewRecord = terms.extend({
  status: z.literal("crew-experienced"),
  evidence: z.literal("repeated-firsthand"),
  approved: z.literal(true),
  editorialListingApproved: z.literal(true),
  listingApproved: z.literal(false),
  verified: z.literal(false),
  instructions: z.literal(crewNotice),
  confirmedOn: z.never().optional(),
  feedbackRevision: z.never().optional(),
});
// A separately approved colleague report must not imply that the editor has
// personally used the offer. Keep the same negative merchant/feedback flags.
const crewReportedRecord = crewRecord.extend({
  status: z.literal("crew-reported"),
  evidence: z.literal("colleague-report"),
  instructions: z.literal(crewReportNotice),
});
const record = z.discriminatedUnion("status", [merchantRecord, crewRecord, crewReportedRecord]);
const business = z.strictObject({
  id,
  name: text,
  categories: z.array(z.enum(Object.keys(categories) as Category[])).min(1),
  website: publicWebsite.optional(),
  branches: z.array(record).min(1),
});

export const catalogueSchema = z.array(business).refine((shops) => {
  const ids = shops.flatMap((shop) => [shop.id, ...shop.branches.map((b) => b.id)]);
  return new Set(ids).size === ids.length;
});

export function isApproved(branch: z.infer<typeof record>) {
  if (branch.status === "crew-experienced") {
    return branch.approved && branch.editorialListingApproved && branch.evidence === "repeated-firsthand"
      && !branch.verified && !branch.listingApproved && branch.instructions === crewNotice;
  }
  if (branch.status === "crew-reported") {
    return branch.approved && branch.editorialListingApproved && branch.evidence === "colleague-report"
      && !branch.verified && !branch.listingApproved && branch.instructions === crewReportNotice;
  }
  return branch.status === "confirmed" && branch.approved && branch.listingApproved && branch.verified;
}

export function isActive(branch: z.infer<typeof record>, today: string) {
  return (
    isApproved(branch) &&
    (!branch.confirmedOn || branch.confirmedOn <= today) &&
    (!branch.startsOn || branch.startsOn <= today) &&
    (!branch.endsOn || today <= branch.endsOn)
  );
}

// Future merchant-confirmed offers may be listed as upcoming, never as active.
// Keep crew observations/reports and unapproved/expired records excluded.
export function isUpcoming(branch: z.infer<typeof record>, today: string) {
  return (
    branch.status === "confirmed" && isApproved(branch) &&
    (!branch.confirmedOn || branch.confirmedOn <= today) &&
    !!branch.startsOn && branch.startsOn > today &&
    (!branch.endsOn || branch.startsOn <= branch.endsOn)
  );
}

export type Branch = z.infer<typeof record>;
export type Business = Omit<z.infer<typeof business>, "branches"> & { branches: Branch[] };

// Presentation only: keep the approved catalogue intact and suppress only known,
// equivalent wording; novel or more specific conditions remain visible.
export function distinctDetailTerms(branch: Pick<Branch, "offer" | "scope" | "instructions" | "purchase" | "restrictions">) {
  const clean = (value: string) => value.trim().toLocaleLowerCase("da-DK").replace(/[.!?]+$/, "");
  const offer = clean(branch.offer);
  const scope = clean(branch.scope);
  const purchase = clean(branch.purchase);
  const instructions = clean(branch.instructions);
  const restriction = branch.restrictions ? clean(branch.restrictions) : "";
  const repeatedScope = offer === scope || offer.endsWith(" på " + scope);
  const repeatedPurchase = purchase === restriction || purchase === instructions ||
    (purchase === "private køb" && restriction === "kun ved private køb") ||
    (purchase === "køb i uniform" && instructions === "vær i uniform") ||
    (purchase === "spørg personalet inden køb" && instructions.endsWith(". " + purchase));
  return { scope: repeatedScope ? undefined : branch.scope, purchase: repeatedPurchase ? undefined : branch.purchase };
}

// Private working files cannot serve as catalogues. Unknown fields, malformed dates,
// unverified coordinates and ambiguous IDs fail closed, including on detail links.
export function readPublished(input: unknown, today = copenhagenDay(), includeUpcoming = false): Business[] {
  const result = catalogueSchema.safeParse(input);
  if (!result.success) return [];
  return result.data.flatMap((shop) => {
    const branches = shop.branches.filter((b) => isActive(b, today) || (includeUpcoming && isUpcoming(b, today)));
    return branches.length ? [{ ...shop, branches }] : [];
  });
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFC")
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "aa")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/oe/g, "o")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\bkbh\b/g, "kobenhavn");
}

export type Filters = { query: string; category: Category | "all"; area: Area | "all" };
export function findPlaces(shops: Business[], filters: Filters, distances: ReadonlyMap<string, number>) {
  const tokens = normalize(filters.query).split(" ").filter(Boolean);
  const words = tokens.filter((word) => tokens.length === 1 || (word !== "og" && word !== "and"));
  const copenhagen = words.includes("kobenhavn");
  return shops
    .flatMap((shop) => {
      if (filters.category !== "all" && !shop.categories.includes(filters.category)) return [];
      const common = [shop.name, shop.name.replace(/[’']/g, ""), ...shop.categories.flatMap((c) => categories[c])];
      const matches = shop.branches.filter((branch) => {
        if (filters.area !== "all" && branch.area !== filters.area) return false;
        if (!words.length) return true;
        const fields = [...common, branch.address, ...areas[branch.area]].map(normalize);
        const terms = new Set(fields.flatMap((field) => field.split(" ")));
        const compact = fields.map((field) => field.replace(/ /g, "")).join(" ");
        const simplified = compact.replace(/ae/g, "e");
        return words.every((word) => {
          // A hospital abbreviation or postal district must stand alone, e.g. RH or Kbh Ø.
          if (/^(rh|bbh|frb)$/.test(word) || (copenhagen && /^(k|n|nv|o|s|sv|v)$/.test(word))) {
            return terms.has(word);
          }
          return compact.includes(word) || simplified.includes(word);
        });
      });
      const km = (branch: Branch) => distances.get(branch.id) ?? Infinity;
      const branch = matches.sort((a, b) => km(a) - km(b))[0];
      return branch ? [{ shop, branch, matches, distance: distances.get(branch.id) }] : [];
    })
    .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
}

export function mapLinks(branch: Pick<Branch, "address">) {
  // Maps receive only the destination, never the device position or the search string.
  const destination = encodeURIComponent(branch.address);
  return {
    "Apple Maps": "https://maps.apple.com/?q=" + destination,
    "Google Maps": "https://www.google.com/maps/search/?api=1&query=" + destination,
    OpenStreetMap: "https://www.openstreetmap.org/search?query=" + destination,
  };
}

export type MapProvider = keyof ReturnType<typeof mapLinks>;
export const mapProviders = ["Apple Maps", "Google Maps", "OpenStreetMap"] as const satisfies readonly MapProvider[];
export const mapPreferenceKey = "ambuassist.perks.maps.v1";
export function parseMapProvider(value: unknown): MapProvider | undefined {
  return mapProviders.find((name) => name === value);
}
export function merchantLinks(shop: Pick<Business, "website">, branch: Pick<Branch, "website" | "phone">) {
  return { website: branch.website ?? shop.website, phone: branch.phone ? "tel:" + branch.phone : undefined };
}
