import { useMemo } from "react";
import { Text, View } from "react-native";
import { theme } from "../../ui/theme";
import type { AssessmentDefinition } from "../../domain/assessment-flow/flow";
import type { ReferenceDoc } from "../../services/referenceService";
import { Subtle, Title } from "../../ui/Ui";
import {
  AssessmentQuestionCard,
  AssessmentResultCard,
  type AssessmentChoice,
  getAssessmentUiLabels,
  useAssessmentFlow,
} from "./AssessmentFlow";
import { AssessmentReferenceCards } from "./AssessmentReferenceCards";

export type FixedChoiceItem<Answer> = {
  id: string;
  title: string;
  subtitle?: string;
  choices: readonly AssessmentChoice<Answer>[];
};

export type FixedChoiceResult = {
  score: string;
  interpretation: string;
  supportingText?: string;
};

export function FixedChoiceAssessment<Answer>({
  title,
  showTitle = true,
  intro,
  items,
  evaluate,
  reference,
  lang,
  footer,
  warningForAnswers,
}: {
  title: string;
  showTitle?: boolean;
  intro: string;
  items: readonly FixedChoiceItem<Answer>[];
  evaluate: (answers: Partial<Record<string, Answer>>) => FixedChoiceResult;
  reference: ReferenceDoc | null;
  lang: "en" | "da";
  footer?: string;
  warningForAnswers?: (answers: Partial<Record<string, Answer>>) => string | undefined;
}) {
  const ids = items.map((item) => item.id).join("|");
  const definition = useMemo<AssessmentDefinition<string, Answer>>(
    () => ({
      startStepId: items[0].id,
      steps: items.map((item, index) => ({
        id: item.id,
        next: () => items[index + 1]?.id ?? null,
      })),
    }),
    // Item labels can change with language without changing navigation.
    [ids],
  );
  const flow = useAssessmentFlow(definition);
  const warning = warningForAnswers?.(flow.state.answers);
  const current = items.find((item) => item.id === flow.currentStepId);
  const result = flow.state.completed && items.every(item =>
    flow.state.answers[item.id] !== null && item.choices.some(choice => Object.is(choice.value,flow.state.answers[item.id]))
  ) ? evaluate(flow.state.answers) : {score:"—",interpretation:lang==="da"?"Ufuldstændig vurdering":"Assessment incomplete",supportingText:undefined};

  return (
    <View style={{ width: "100%", maxWidth: 780, alignSelf: "center", gap: 9 }}>
      {showTitle || intro ? <View style={{ gap: 2, paddingHorizontal: 2 }}>
        {showTitle ? <Title style={{ fontSize: 17, lineHeight: 22 }}>{title}</Title> : null}
        {intro ? <Subtle style={{ fontSize: 13, lineHeight: 18 }}>{intro}</Subtle> : null}
      </View> : null}
      {warning && <Text accessibilityRole="alert" style={{ color: theme.colors.warn, fontWeight: "800" }}>{warning}</Text>}
      {flow.state.completed ? (
        <AssessmentResultCard
          score={result.score}
          interpretation={result.interpretation}
          supportingText={result.supportingText}
          onReview={flow.back}
          onRestart={flow.restart}
          labels={getAssessmentUiLabels(lang)}
        />
      ) : current ? (
        <AssessmentQuestionCard
          title={current.title}
          subtitle={current.subtitle}
          progress={flow.progress}
          choices={current.choices}
          selected={flow.state.answers[current.id]}
          onSelect={(answer) => flow.answer(current.id, answer)}
          onBack={flow.back}
          canGoBack={flow.state.position > 0}
          labels={getAssessmentUiLabels(lang)}
        />
      ) : null}
      <AssessmentReferenceCards reference={reference} lang={lang} />
      {footer ? <Subtle style={{ textAlign: "center" }}>{footer}</Subtle> : null}
    </View>
  );
}
