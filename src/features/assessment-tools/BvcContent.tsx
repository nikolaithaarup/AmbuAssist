import { unavailableChoice } from "./scoreReview";
import type { Key } from "../../i18n/strings";
import { useT } from "../../i18n/useT";
import type { ReferenceDoc } from "../../services/referenceService";
import { classifyBvc, sumAssessmentAnswers } from "../../domain/assessments/simpleScores";
import {
  FixedChoiceAssessment,
  type FixedChoiceItem,
} from "../assessment-flow/FixedChoiceAssessment";

const baseline = {
  da: "Ved kendt vanlig adfærd: Giv kun 1, hvis adfærden er tydeligt forstærket. Hvis personens normale adfærd ikke er kendt, vurder det, du observerer nu.",
  en: "When usual behaviour is known, score 1 only if it has clearly increased. If the person's baseline is unknown, rate what you observe now.",
};
const sourceUrl = "https://www.risk-assessment.no/files/bvc-versions/BVC%20Danish.pdf";
const definitions: readonly { id: string; labelKey: Key; da: string; en: string }[] = [
  { id: "confused", labelKey: "bvc_item_confused", da: "Tydeligt forvirret, fx desorienteret i tid, sted eller person.", en: "Clearly confused, for example disoriented to time, place or person." },
  { id: "irritable", labelKey: "bvc_item_irritable", da: "Bliver let irriteret, fx ved kontakt med andre.", en: "Easily irritated, for example by contact with others." },
  { id: "boisterous", labelKey: "bvc_item_boisterous", da: "Støjende og vredladen adfærd, fx råben eller smækken med døre.", en: "Noisy, angry behaviour, such as shouting or slamming doors." },
  { id: "verbal", labelKey: "bvc_item_verbal", da: "Bruger ord til at true eller skræmme. Hævet stemme alene tæller ikke her.", en: "Uses words to threaten or intimidate. A raised voice alone does not count here." },
  { id: "physical", labelKey: "bvc_item_physical", da: "Truer med kropssprog, fx ved at hæve en knyttet næve mod nogen.", en: "Uses threatening body language, for example raising a clenched fist at someone." },
  { id: "attacking", labelKey: "bvc_item_attacking", da: "Angriber ting, fx ved at slå eller sparke til møbler.", en: "Attacks objects, for example by hitting or kicking furniture." },
];

export default function BvcContent({ lang, reference }: { lang: "en" | "da"; reference: ReferenceDoc | null }) {
  const { t } = useT();
  const items: FixedChoiceItem<number | null>[] = definitions.map((item) => ({
    id: item.id,
    title: t(item.labelKey),
    subtitle: item[lang],
    choices: [
      { value: 0, label: t("no"), badge: "0" },
      { value: 1, label: t("yes"), badge: "1" },
      unavailableChoice(lang),
    ],
  }));
  const sourceReference: ReferenceDoc = {
    key: "bvc",
    ...reference,
    disclaimer: {
      da: "Brug BVC som vurderingsstøtte, ikke som garanti for sikkerhed. Følg lokale procedurer.",
      en: "Use BVC as an assessment aid, not a guarantee of safety. Follow local procedures.",
    },
    sourcesSub: {
      da: "Originalt skema for korttidsvurdering af voldsrisiko i psykiatrien.",
      en: "Original checklist for short-term violence-risk assessment in psychiatry.",
    },
    sources: [{
      id: "bvc-author-approved-danish-checklist",
      title: { da: "BVC: Forfattergodkendt dansk skema", en: "BVC: Author-approved Danish checklist" },
      subtitle: { da: "Seks observationer og risikointervaller fra det originale skema.", en: "Six observations and risk bands from the published checklist." },
      url: { da: sourceUrl, en: sourceUrl },
    }, ...(reference?.sources ?? []).filter((entry) => !!(entry.url?.[lang] || entry.url?.en))],
  };
  return (
    <FixedChoiceAssessment
      title={t("bvc_title")}
      intro={lang === "da" ? `Brøset Violence Checklist: Psykiatrisk vurdering for næste døgn. Lav score garanterer ikke sikkerhed. ${baseline.da}` : `Brøset Violence Checklist: Psychiatric assessment for the next 24 hours. Low risk does not guarantee safety. ${baseline.en}`}
      items={items}
      evaluate={(answers) => {
        const total = sumAssessmentAnswers(definitions.map((item) => item.id), answers, 1);
        if(total===null) return {score:"—",interpretation:lang==="da"?"Ufuldstændig vurdering":"Assessment incomplete"};
        const risk = classifyBvc(total);
        if (!risk) return {score:"—",interpretation:lang==="da"?"Ugyldig vurdering":"Invalid assessment"};
        return {
          score: `${t("bvc_scoreLabel")} ${total} / 6`,
          interpretation: risk === "low" ? t("bvc_low") : risk === "moderate" ? t("bvc_mod") : t("bvc_high"),
          supportingText: t("bvc_result_disclaimer"),
        };
      }}
      reference={sourceReference}
      lang={lang}
    />
  );
}
