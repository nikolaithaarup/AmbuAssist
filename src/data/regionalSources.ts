import type { Lang, ReferenceSource } from "../services/referenceSchema";

const visitation = "https://www.sundhed.dk/sundhedsfaglig/information-til-praksis/hovedstaden/almen-praksis/patientbehandling/patientforloeb/visitation-hovedside/";
const messages = visitation + "visitationsmeddelelser-ny/";
const both = (url: string) => ({ da: url, en: url });

export const DESTINATION_COPIES = [
  {
    id: "1",
    title: { da: "Byen · Gadefortegnelse", en: "Byen · Street directory" },
    subtitle: {
      da: "Kopi fra Region Hovedstaden. Revideret 15. januar 2025.",
      en: "Capital Region copy. Revised 15 January 2025.",
    },
    url: both("https://drive.google.com/file/d/18gnYztqAw40PxuGuP5N_iEDmksYk-eIX/view?usp=sharing"),
  },
  {
    id: "2",
    title: { da: "Regionen · Akutte behandlingssteder", en: "Regionen · Acute care sites" },
    subtitle: {
      da: "Kopi fra Region Hovedstaden, 21. maj 2025. Nogle hospitalskoder afviger fra oversigten på sundhed.dk.",
      en: "Capital Region copy, 21 May 2025. Some hospital codes differ from the listing on sundhed.dk.",
    },
    url: both("https://drive.google.com/file/d/1HS25c5EPt1oP3WbzT6jA99TMiprOgvVh/view?usp=sharing"),
  },
];

export const DESTINATION_CONTEXT = [
  {
    id: "regionh-acute-sites",
    title: { da: "Sundhed.dk · Akutte behandlingssteder", en: "Sundhed.dk · Acute care sites" },
    subtitle: {
      da: "Oversigt for praksis, opdateret 22. oktober 2026. Følg den lokale præhospitale instruks ved valg af modtagested.",
      en: "Primary care overview updated 22 October 2026. Follow local prehospital instructions to confirm the receiving site.",
    },
    url: both(visitation + "optageomraader-og-behandlingssteder-for-hovedfunktioner/behandlingssteder-akut/"),
  },
  {
    id: "regionh-neurology-south",
    title: { da: "Sundhed.dk · Neurologi i Syd", en: "Sundhed.dk · Neurology in Syd" },
    subtitle: {
      da: "Ansvarligt hospital og fysisk modtagested kan være forskellige. Kontrollér matriklen.",
      en: "The responsible hospital and the receiving site may differ. Confirm the physical location.",
    },
    url: both(messages + "neurologi-og-neurofysiologi/neurologi/"),
  },
];

export const CONTACT_CONTEXT = [
  {
    id: "regionoest-public",
    title: { da: "Region Østdanmark · Borgernes akutnumre", en: "Eastern Denmark · Public urgent care numbers" },
    subtitle: {
      da: "Meddelelse af 21. december 2026 om 1813 og 1818. Interne vagttelefoner skal kontrolleres særskilt.",
      en: "21 December 2026 notice on 1813 and 1818. Verify internal duty lines separately.",
    },
    url: both("https://www.regionoest.dk/nyheder/2026/akutnumrene-1818-og-1813-fortsaetter-efter-aarsskiftet"),
  },
  {
    id: "regionh-cvi",
    title: { da: "Sundhed.dk · Central Visitation", en: "Sundhed.dk · Central referrals" },
    subtitle: { da: "Telefonnumre til CVI Byen, Midt, Nord og Syd.", en: "CVI numbers for Byen, Midt, Nord and Syd." },
    url: both(visitation + "central-visitation/cvi-lok-tlf-fax/"),
  },
  {
    id: "regionh-cardiology",
    title: { da: "Sundhed.dk · Kardiologi", en: "Sundhed.dk · Cardiology" },
    subtitle: { da: "Vagthavende kardiolog på Rigshospitalet.", en: "On-call cardiologist at Rigshospitalet." },
    url: both(messages + "kardiologi/"),
  },
  {
    id: "regionh-trauma",
    title: { da: "Sundhed.dk · Traumecentret", en: "Sundhed.dk · Trauma Centre" },
    subtitle: {
      da: "Direkte nummer til Traumecentret på Blegdamsvej. Meddelelsen angiver SINE for ambulance og helikopter.",
      en: "Direct line to the Trauma Centre at Blegdamsvej. The notice specifies SINE for ambulances and helicopters.",
    },
    url: both(messages + "akutklinikker-og-akutmodtagelser/"),
  },
  {
    id: "kk-social",
    title: { da: "Københavns Kommune · Den Sociale Døgnvagt", en: "City of Copenhagen · Social Emergency Service" },
    subtitle: { da: "Kommunens kontaktoplysninger.", en: "Municipal contact details." },
    url: both("https://densocialedognvagt.kk.dk/kontakt-os"),
  },
];

// Preserve remote references. Supplement them with public context even when a
// legacy reference document is returned. Never claim these verify all numbers.
export function withPublicContext(
  lang: Lang,
  context: ReferenceSource[],
  sources: { id: string; title: string; subtitle: string; url?: string }[],
) {
  const extra = context
    .filter((item) => !sources.some((s) => s.url && s.url === item.url?.[lang]))
    .map((item) => ({
      id: sources.some((s) => s.id === item.id) ? `context-${item.id}` : item.id,
      title: item.title[lang],
      subtitle: item.subtitle[lang],
      url: item.url?.[lang],
    }));
  return [...extra, ...sources];
}

// A Firestore document may still point at an older copy. Match the exact URL,
// never the numeric seed id, and preserve any additional local directions.
export function describeCopies(
  lang: Lang,
  copies: ReferenceSource[],
  remote?: ReferenceSource[],
) {
  return (remote?.length ? remote : copies).map((source) => {
    const url = source.url?.[lang];
    const verified = url && copies.find((item) => item.url?.[lang] === url);
    const subtitle = source.subtitle[lang];
    return {
      id: source.id,
      title: source.title[lang],
      subtitle: verified && verified.subtitle[lang] !== subtitle
        ? `${verified.subtitle[lang]} ${subtitle}`.trim()
        : subtitle,
      url,
    };
  });
}
