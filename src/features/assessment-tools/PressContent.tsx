import { useMemo } from "react";
import { Text } from "react-native";
import { theme } from "../../ui/theme";
import { scoreReference, unavailableChoice } from "./scoreReview";
import type { AssessmentDefinition } from "../../domain/assessment-flow/flow";
import {
  calculatePressResult,
  type PressItemId,
} from "../../domain/assessments/press";
import type { Key } from "../../i18n/strings";
import { useT } from "../../i18n/useT";
import type { ReferenceDoc } from "../../services/referenceService";
import { Subtle, Title } from "../../ui/Ui";
import { AssessmentCard as Card } from "../../ui/AssessmentCompact";
import {
  AssessmentQuestionCard,
  AssessmentResultCard,
  getAssessmentUiLabels,
  useAssessmentFlow,
} from "../assessment-flow/AssessmentFlow";
import { AssessmentReferenceCards } from "../assessment-flow/AssessmentReferenceCards";

type Item = { id: PressItemId; titleKey: Key; part: 1 | 2 };
const items: readonly Item[] = [
  { id: "p1_face", titleKey: "press_p1_face_title", part: 1 },
  { id: "p1_arm", titleKey: "press_p1_arm_title", part: 1 },
  { id: "p1_speech", titleKey: "press_p1_speech_title", part: 1 },
  { id: "p1_other", titleKey: "press_p1_other_title", part: 1 },
  { id: "p2_loc", titleKey: "press_p2_loc_title", part: 2 },
  { id: "p2_gaze", titleKey: "press_p2_gaze_title", part: 2 },
];

const definition: AssessmentDefinition<PressItemId, number | null> = {
  startStepId: items[0].id,
  steps: items.map((item, index) => ({
    id: item.id,
    next: (_, answers) => item.id === "p1_other" && !calculatePressResult(answers).part2Required
      ? null
      : items[index + 1]?.id ?? null,
  })),
  totalSteps: (answers) => calculatePressResult(answers).part2Required ? 6 : 4,
};

export default function PressContent({ lang, reference }: {
  lang: "en" | "da";
  reference: ReferenceDoc | null;
}) {
  const { t } = useT();
  const flow = useAssessmentFlow(definition);
  const current = items.find((item) => item.id === flow.currentStepId);
  const result = useMemo(
    () => calculatePressResult(flow.state.answers),
    [flow.state.answers],
  );

  return (
    <>
      <Card>
        <Title>{t("press_title")}</Title>
        <Subtle>{lang === "da" ? "PreSS kan ikke udelukke stroke. Følg lokal instruks og kontakt neurolog ved indikation." : "PreSS cannot rule out stroke. Follow local guidance and consult neurology when indicated."}</Subtle>
        {result.anyFinding ? (
          <Text accessibilityRole="alert" style={{ color: theme.colors.warn, fontWeight: "800" }}>
            {lang === "da" ? "Neurologiske fund markeret. Afvent ikke en fuld score." : "Neurological findings selected. Do not wait for a complete score."}
          </Text>
        ) : null}
      </Card>
      {flow.state.completed ? (
        <AssessmentResultCard
          score={!result.complete ? "—" : `${t("press_part1_score")} ${result.part1Score}` +
            (result.part2Required ? ` · ${t("press_part2_score")} ${result.part2Score}` : "")}
          interpretation={
            !result.complete ? (lang === "da" ? "Ufuldstændig vurdering" : "Assessment incomplete")
              : !result.part1Positive ? t("press_part1_negative")
              : result.part2Positive ? (lang === "da" ? "Positiv screening for mulig storkarsokklusion." : "Positive screen for possible large vessel occlusion.")
              : t("press_part1_positive") + (lang === "da" ? " Storkarsokklusion kan ikke udelukkes." : " Large vessel occlusion cannot be excluded.")
          }
          supportingText={t("press_result_disclaimer")}
          onReview={flow.back}
          onRestart={flow.restart}
          labels={getAssessmentUiLabels(lang)}
        />
      ) : current ? (
        <AssessmentQuestionCard
          title={t(current.titleKey)}
          subtitle={
            current.part === 1
              ? `${t("press_part1_title")} · ${t("press_part1_sub")}`
              : `${t("press_part2_title")} · ${lang === "da" ? "Armdrift medregnes fra del 1" : "Arm drift carried over from part 1"}`
          }
          progress={flow.progress}
          choices={[
            { value: 0, label: t("press_opt_no"), badge: "0" },
            { value: 1, label: t("press_opt_yes"), badge: "1" },
            unavailableChoice(lang),
          ]}
          selected={flow.state.answers[current.id]}
          onSelect={(answer) => flow.answer(current.id, answer)}
          onBack={flow.back}
          canGoBack={flow.state.position > 0}
          labels={getAssessmentUiLabels(lang)}
        />
      ) : null}
      <AssessmentReferenceCards
        reference={scoreReference("press", reference)}
        lang={lang}
      />
    </>
  );
}
