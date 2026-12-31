import type { Key } from "../../i18n/strings";
import { useT } from "../../i18n/useT";
import type { ReferenceDoc } from "../../services/referenceService";

import {
  FixedChoiceAssessment,
  type FixedChoiceItem,
} from "../assessment-flow/FixedChoiceAssessment";

const definitions: readonly {
  id: string;
  titleKey: Key;
  options: readonly Key[];
}[] = [
  { id: "appearance", titleKey: "apgar_appearance_title", options: ["apgar_appearance_0", "apgar_appearance_1", "apgar_appearance_2"] },
  { id: "pulse", titleKey: "apgar_pulse_title", options: ["apgar_pulse_0", "apgar_pulse_1", "apgar_pulse_2"] },
  { id: "grimace", titleKey: "apgar_grimace_title", options: ["apgar_grimace_0", "apgar_grimace_1", "apgar_grimace_2"] },
  { id: "activity", titleKey: "apgar_activity_title", options: ["apgar_activity_0", "apgar_activity_1", "apgar_activity_2"] },
  { id: "respiration", titleKey: "apgar_respiration_title", options: ["apgar_respiration_0", "apgar_respiration_1", "apgar_respiration_2"] },
];

export default function ApgarContent({ lang, reference }: { lang: "en" | "da"; reference: ReferenceDoc | null }) {
  const { t } = useT();
  const items: FixedChoiceItem<number>[] = definitions.map((item) => ({
    id: item.id,
    title: t(item.titleKey),
    choices: item.options.map((labelKey, points) => ({
      value: points,
      label: t(labelKey),
      badge: String(points),
    })),
  }));
  return (
    <FixedChoiceAssessment
      title={t("apgar_title")}
      intro={t("apgar_sub") + (lang === "da" ? " · Reference, resultat tilbageholdt." : " · Reference, result withheld.")}
      items={items}
      evaluate={() => {
        return { score: lang === "da" ? "Resultat tilbageholdt" : "Result withheld", interpretation: lang === "da" ? "Klinisk anvendelse og fortolkning afventer verifikation. Brug gældende godkendt instruks." : "Clinical applicability and interpretation await verification. Follow current approved instructions." };
      }}
      reference={reference}
      lang={lang}
      footer={t("apgar_disclaimer")}
    />
  );
}
