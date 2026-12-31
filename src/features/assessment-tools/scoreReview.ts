import type { ReferenceDoc } from "../../services/referenceService";

export function unavailableChoice(lang: "en" | "da") {
  return { value: null, label: lang === "da" ? "Kan ikke vurderes" : "Cannot assess" };
}

const sources = {
  apgar: [
    ["Apgar · 1953", "https://digirepo.nlm.nih.gov/ext/document/101584647X152/PDF/101584647X152.pdf"],
    ["AAP / ACOG · The Apgar Score · 2015", "https://doi.org/10.1542/peds.2015-2651"],
  ],
  flacc: [
    ["Bristol Royal Hospital for Children · FLACC", "https://www.uhbristol.nhs.uk/media/3559615/flacc.pdf"],
    ["Open RN · FLACC · Table 14.5e", "https://www.ncbi.nlm.nih.gov/books/NBK615330/"],
  ],
  press: [
    ["Gude et al. · PreSS · 2022", "https://pubmed.ncbi.nlm.nih.gov/35023151/"],
    ["ILCOR · PreSS · 2024 · Table 1", "https://ilcor.org/uploads/Appendix-B5-FA-EvUps-2024.pdf#page=8"],
  ],
  wells: [
    ["NICE NG158 · Table 1", "https://www.nice.org.uk/guidance/ng158/resources/venous-thromboembolic-diseases-diagnosis-management-and-thrombophilia-testing-pdf-66141847001797#page=7"],
  ],
  spine: [
    ["Nationalt akutkirurgisk tværfagligt forum · NKR · §8", "https://www.sst.dk/media/anldheui/p2-puljenkr-for-spinal-stabilisering-af-voksne-traumepatienter.pdf?hash=F6E0FFAD5C25C5B9535C1B6B24DB0ACA&sc_lang=da#page=25"],
  ],
} as const;

export function scoreReference(key: keyof typeof sources, reference: ReferenceDoc | null): ReferenceDoc {
  return {
    ...reference,
    key,
    disclaimer: reference?.disclaimer ?? {
      da: "Vurderingsstøtte. Følg gældende lokal instruks og klinisk vurdering.",
      en: "Assessment aid. Follow current local guidance and clinical judgement.",
    },
    sourcesSub: {
      da: "Lokal godkendelse af værktøjet er ikke bekræftet.",
      en: "Local approval of the tool is unconfirmed.",
    },
    sources: [
      ...sources[key].map(([title, url]) => ({
        id: url, title: { da: title, en: title }, subtitle: { da: "", en: "" }, url: { da: url, en: url },
      })),
      ...(reference?.sources ?? []).filter((entry) => !!(entry.url?.da || entry.url?.en)),
    ],
  };
}
