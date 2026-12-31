import { useEffect, useState } from "react";
import { Platform, ScrollView, View } from "react-native";
import {
  calculateWellsDvtScore,
  classifyWellsDvtTwoTier,
  scoreWellsDvtCriterion,
  type WellsDvtCriterion,
  type WellsDvtSelections,
} from "../../../src/domain/wells-dvt/scoring";
import {
  FixedChoiceAssessment,
  type FixedChoiceItem,
} from "../../../src/features/assessment-flow/FixedChoiceAssessment";
import { scoreReference, unavailableChoice } from "../../../src/features/assessment-tools/scoreReview";
import { useT } from "../../../src/i18n/useT";
import { getReference, type ReferenceDoc } from "../../../src/services/referenceService";
import { useSettings } from "../../../src/state/settings";
import { Background } from "../../../src/ui/Background";
import { Screen } from "../../../src/ui/Ui";

const items: readonly { id: WellsDvtCriterion; en: string; da: string }[] = [
  { id: "cancer", en: "Active cancer (treatment ongoing / within 6 months / palliative)", da: "Aktiv cancer (behandling igang / indenfor 6 mdr / palliativ)" },
  { id: "paralysis", en: "Paralysis, paresis, or recent lower-limb plaster cast", da: "Lammelse/parese eller nylig gipsimmobilisering af underekstremitet" },
  { id: "bedridden", en: "Recently bedridden ≥ 3 days or major surgery under general or regional anaesthesia within 12 weeks", da: "Nyligt sengeleje ≥ 3 dage eller større operation under generel eller regional anæstesi inden for 12 uger" },
  { id: "tenderness", en: "Localized tenderness along the deep venous system", da: "Ømhed langs det dybe venesystem" },
  { id: "swollen_leg", en: "Entire leg swollen", da: "Hævelse af hele underekstremiteten" },
  { id: "calf_3cm", en: "Calf circumference ≥ 3 cm greater than the asymptomatic side, measured 10 cm below the tibial tuberosity", da: "Lægomkreds ≥ 3 cm større end på den symptomfrie side, målt 10 cm under tuberositas tibiae" },
  { id: "pitting", en: "Pitting oedema confined to the symptomatic leg", da: "Pitting ødem (kun i symptomgivende ben)" },
  { id: "collateral", en: "Collateral superficial veins (non-varicose)", da: "Udvidede overfladiske vener (ikke varicer)" },
  { id: "previous", en: "Previously documented DVT", da: "Tidligere dokumenteret DVT" },
  { id: "alt_dx", en: "Alternative diagnosis at least as likely as DVT", da: "Anden diagnose mindst lige så sandsynlig som DVT" },
];

export default function WellsDvt() {
  const { t } = useT();
  const { settings } = useSettings();
  const lang = settings.language === "da" ? "da" : "en";
  const [reference, setReference] = useState<ReferenceDoc | null>(null);
  useEffect(() => {
    let active = true;
    getReference("wells").then((value) => { if (active) setReference(value); }).catch(() => { if (active) setReference(null); });
    return () => { active = false; };
  }, []);

  const flowItems: FixedChoiceItem<boolean | null>[] = items.map((item) => {
    const points = scoreWellsDvtCriterion(item.id);
    return {
      id: item.id,
      title: item[lang],
      subtitle: `${points > 0 ? "+" : ""}${points} ${t("news2_points")}`,
      choices: [
        { value: false, label: t("no") },
        { value: true, label: t("yes") },
        unavailableChoice(lang),
      ],
    };
  });
  return (
    <Background>
      <Screen>
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
          <View style={{ gap: 12, marginTop: Platform.OS === "web" ? 0 : 12 }}>
            <FixedChoiceAssessment
              title={t("wells_title")}
              showTitle={false}
              intro={lang === "da"
                ? "NICE NG158 · Mistanke om DVT i ben hos ikke-gravide voksne. Scoren kan ikke udelukke DVT eller lungeemboli."
                : "NICE NG158 · Suspected leg DVT in non-pregnant adults. The score cannot exclude DVT or pulmonary embolism."}
              items={flowItems}
              evaluate={(answers) => {
                const selections = answers as WellsDvtSelections;
                const score = calculateWellsDvtScore(selections);
                const likely = score === null ? null : classifyWellsDvtTwoTier(score);
                if (likely === null) return { score: "—", interpretation: lang === "da" ? "Ufuldstændig vurdering" : "Assessment incomplete" };
                // The regional three-level form uses different item definitions.
                // Do not feed a two-level form into an incompatible classifier.
                return {
                  score: `${t("wells_score")}: ${score}`,
                  interpretation: `${t("wells_twoLevel")}: ${likely ? t("wells_result_twolevel_likely") : t("wells_result_twolevel_unlikely")}`,
                  supportingText: lang === "da"
                    ? "Følg lokal udredningsinstruks. Tre-niveaumodellen kræver en separat vurdering."
                    : "Follow local diagnostic guidance. The three-level model requires a separate assessment.",
                };
              }}
              reference={scoreReference("wells", reference)}
              lang={lang}
            />
          </View>
        </ScrollView>
      </Screen>
    </Background>
  );
}
