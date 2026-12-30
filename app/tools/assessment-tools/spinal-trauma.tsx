import { useEffect, useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useT } from "../../../src/i18n/useT";
import type { Key } from "../../../src/i18n/strings";
import {
  getReference,
  type ReferenceDoc,
} from "../../../src/services/referenceService";
import { useSettings } from "../../../src/state/settings";
import { Background } from "../../../src/ui/Background";
import { ClinicalDisclosure } from "../../../src/ui/ClinicalDisclosure";
import { Screen, Subtle } from "../../../src/ui/Ui";
import { theme } from "../../../src/ui/theme";
import { ToolPageHeader, ToolSurface } from "../../../src/ui/ToolSurface";
import type { AssessmentDefinition } from "../../../src/domain/assessment-flow/flow";
import {
  AssessmentQuestionCard,
  AssessmentResultCard,
  getAssessmentUiLabels,
  useAssessmentFlow,
} from "../../../src/features/assessment-flow/AssessmentFlow";
import {
  getSpinalTraumaTransition, isSpinalTraumaStep, spinalOutcome,
  type SpinalTraumaStepId as StepId, type SpinalTraumaAnswer as AnswerKey,
} from "../../../src/domain/assessments/spinalTrauma";
import { scoreReference } from "../../../src/features/assessment-tools/scoreReview";

const steps: {id: StepId; questionKey: Key}[] = [
  { id: "eligibility", questionKey: "spine_info_trauma" },
  { id: "penetrating", questionKey: "spine_step1_q" },
  { id: "critical", questionKey: "spine_step2_q" },
  { id: "tenderOrNeuro", questionKey: "spine_step3_q" },
];

const flowDefinition: AssessmentDefinition<StepId, AnswerKey> = {
  startStepId: "eligibility",
  steps: steps.map((step) => ({
    id: step.id,
    next: (answer) => {
      const next = getSpinalTraumaTransition(step.id, answer);
      return isSpinalTraumaStep(next) ? next : null;
    },
  })),
  totalSteps: (answers) => {
    if (answers.eligibility && answers.eligibility !== "yes") return 1;
    if (answers.penetrating && answers.penetrating !== "no") return 2;
    if (answers.critical && answers.critical !== "no") return 3;
    return 4;
  },
};

export default function SpinalTraumaFlow() {
  const { t } = useT();
  const { settings } = useSettings();
  const lang = settings.language === "da" ? "da" : "en";

  const [reference, setReference] = useState<ReferenceDoc | null>(null);
  const flow = useAssessmentFlow(flowDefinition);
  const [showInfo, setShowInfo] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadReference() {
      try {
        const data = await getReference("spine");
        if (!active) return;
        setReference(data);
      } catch (error) {
        console.error("Failed to load spine reference:", error);
        if (!active) return;
        setReference(null);
      }
    }

    loadReference();

    return () => {
      active = false;
    };
  }, []);

  const currentStep = steps.find((step) => step.id === flow.currentStepId);
  const outcome = spinalOutcome(flow.state.answers);
  const sources = scoreReference("spine", reference);
  const disclaimerText = sources.disclaimer[lang];
  const sourcesSubText = sources.sourcesSub[lang];
  const da = lang === "da";
  const labels = getAssessmentUiLabels(lang);
  const outcomeTitle = outcome === "unavailable"
    ? (da ? "Ingen anbefaling" : "No recommendation")
    : outcome === "none"
    ? t("spine_outcome_none_title")
    : outcome === "spinal"
      ? t("spine_outcome_spinal_title")
      : t("spine_outcome_time_title");
  const outcomeBody = outcome === "unavailable"
    ? (da ? "Uden for målgruppen eller uafklarede fund. Følg lokal traumeinstruks." : "Outside scope or uncertain findings. Follow local trauma guidance.")
    : outcome === "none"
    ? t("spine_outcome_none_body")
    : outcome === "spinal"
      ? t("spine_outcome_spinal_body")
      : t("spine_outcome_time_body");
  const outcomePractical = outcome === "unavailable"
    ? t("spine_page_disclaimer")
    : outcome === "none"
    ? t("spine_outcome_none_practical")
    : outcome === "spinal"
      ? t("spine_outcome_spinal_practical")
      : t("spine_outcome_time_practical");

  return (
    <Background>
      <Screen>
        <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
          <ToolPageHeader title={t("spine_title")} subtitle={t("spine_info_trauma")} />

          <ToolSurface style={{ paddingVertical: 4, paddingHorizontal: 10, gap: 5 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("spine_info_title")}
              accessibilityState={{ expanded: showInfo }}
              onPress={() => setShowInfo((current) => !current)}
              style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.72 : 1 })}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ color: theme.colors.text, fontWeight: "900", fontSize: 15 }}>{t("spine_info_title")}</Text>
                {!showInfo ? <Subtle>{t("spine_info_hint")}</Subtle> : null}
              </View>
              <Text accessibilityElementsHidden style={{ color: theme.colors.accentMuted, fontSize: 20 }}>{showInfo ? "⌄" : "›"}</Text>
            </Pressable>
            {showInfo ? (
              <View style={{ gap: 9, paddingBottom: 10 }}>
                <Text style={{ color: theme.colors.text, lineHeight: 20 }}>{t("spine_info_trauma")}</Text>
                <Text style={{ color: theme.colors.text, fontWeight: "900" }}>{t("spine_info_abc_title")}</Text>
                <Subtle>{t("spine_info_abc")}</Subtle>
                <Text style={{ color: theme.colors.text, fontWeight: "900" }}>{t("spine_info_tender_title")}</Text>
                <Subtle>{t("spine_info_tender")}</Subtle>
                <Text style={{ color: theme.colors.text, fontWeight: "900" }}>{t("spine_info_neuro_title")}</Text>
                <Subtle>{t("spine_info_neuro")}</Subtle>
              </View>
            ) : null}
          </ToolSurface>

          {flow.state.completed && outcome ? (
            <AssessmentResultCard
              title={t("spine_result")}
              score={outcomeTitle}
              interpretation={outcomeBody}
              supportingText={`${outcomePractical}\n\n${t("spine_result_disclaimer")}`}
              onReview={flow.back}
              onRestart={() => {
                flow.restart();
                setShowInfo(false);
              }}
              labels={labels}
            />
          ) : currentStep ? (
            <AssessmentQuestionCard
              title={currentStep.id === "eligibility"
                ? (da ? "Er alle ovenstående kriterier opfyldt?" : "Are all the above criteria met?")
                : t(currentStep.questionKey)}
              subtitle={da ? "Vælg kun nej ved sikker vurdering. Forsink aldrig ABCDE eller transport." : "Only answer no when certain. Never delay ABCDE or transport."}
              progress={flow.progress}
              choices={[
                { label: t("yes"), value: "yes" as const },
                { label: t("no"), value: "no" as const },
                { label: da ? "Kan ikke vurderes" : "Cannot assess", value: "unavailable" as const },
              ]}
              selected={flow.state.answers[currentStep.id]}
              onSelect={(answer) => flow.answer(currentStep.id, answer)}
              onBack={flow.back}
              canGoBack={flow.state.position > 0}
              labels={labels}
            />
          ) : null}

          <ClinicalDisclosure
            disclaimer={disclaimerText}
            sourcesIntro={sourcesSubText}
            sources={sources.sources.map((source) => ({
              id: source.id,
              title: source.title?.[lang] ?? source.title?.en ?? "",
              subtitle: source.subtitle?.[lang] ?? source.subtitle?.en ?? "",
              url: source.url?.[lang] ?? source.url?.en,
            }))}
          />

          <Subtle style={{ textAlign: "center", marginTop: 2 }}>
            {t("spine_disclaimer")}
          </Subtle>
        </ScrollView>
      </Screen>
    </Background>
  );
}
