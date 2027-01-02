// Small merchant identification marks; source and limited-use rationale are documented.
// A plain name tile is the fallback where artwork lacks documented suitable rights.
// The McDonald's path is the published PD-textlogo vector (see docs/MANDSKABSFORDELE.md).
export const goldenArches = { viewBox: "0 0 272.70001 238.5", fill: "#fc0", path: "m195.8 17.933c23.3 0 42.2 98.3 42.2 219.7h34c0-130.7-34.3-236.5-76.3-236.5-24 0-45.2 31.7-59.2 81.5-14-49.8-35.2-81.5-59-81.5-42 0-76.2 105.7-76.2 236.4h34c0-121.4 18.7-219.6 42-219.6s42.2 90.8 42.2 202.8h33.8c0-112 19-202.8 42.3-202.8" } as const;

type Identity = { label: string; background: string; foreground: string; arches?: true;
  wordmark?: number | string | { uri: string }; };
const knownIdentities: Record<string, Identity> = {
  "cafe-nims": { label: "NIMS", background: "#344232", foreground: "#e6eccb", wordmark: require("../../../assets/perks/nims-wordmark.png") },
  "kenneths-bageri": { label: "KB", background: "#3e3930", foreground: "#efe0c3", wordmark: require("../../../assets/perks/kenneths-wordmark.png") },
  "restaurant-siesta": { label: "SIESTA", background: "#263d3f", foreground: "#cde9e5" },
  "cafe-nanis": { label: "NANIS", background: "#3e3930", foreground: "#efe0c3", wordmark: require("../../../assets/perks/nanis-wordmark.png") },
  "hilleroed-smoerrebroed": { label: "HS", background: "#344232", foreground: "#e6eccb", wordmark: require("../../../assets/perks/hilleroed-wordmark.png") },
  "7eleven": { label: "7-Eleven", background: "#344232", foreground: "#e6eccb", wordmark: require("../../../assets/perks/7eleven-wordmark.png") },
  "kolumbia": { label: "KOLUMBIA", background: "#344232", foreground: "#e6eccb" },
  "mcdonalds-hvidovre-hospital": { label: "McD", background: "#302f25", foreground: "#ffe69b", arches: true },
};

export function merchantIdentity(shopId: string, shopName?: string): Identity | undefined {
  if (shopId.startsWith("demo-")) return undefined;
  if (Object.prototype.hasOwnProperty.call(knownIdentities, shopId)) return knownIdentities[shopId];
  const label = shopName?.trim().split(/\s+/).slice(0, 3).map((w) => w[0]).join("").toUpperCase();
  return label ? { label, background: "#344232", foreground: "#e6eccb", arches: undefined } : undefined;
}
