import { useDialogInsets } from "../../../../src/ui/useDialogInsets";
import { type Href, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { arrestStore } from "../../../../src/services/cardiacResusStorage";
import { useArrestClock, useArrestSession } from "../../../../src/features/cardiac-resus/useArrestSession";
import { WatchQrImport } from "../../../../src/features/cardiac-resus/WatchQrImport";
import { Background } from "../../../../src/ui/Background";
import { ActionOverlay } from "../../../../src/features/cardiac-resus/ActionOverlay";
import {
  formatElapsed,
  getCardiacLandingActionState,
  getCardiacLandingSummary,
} from "../../../../src/features/cardiac-resus/presentation";
import { hapticReset, hapticSuccess } from "../../../../src/ui/haptics";
import { Screen, Subtle, Title } from "../../../../src/ui/Ui";
import { ToolActionButton, ToolPageHeader, ToolSurface } from "../../../../src/ui/ToolSurface";
import { theme } from "../../../../src/ui/theme";

const SAFETY_TEXT = "Hjertestop er et tids- og hændelsesstøtteværktøj. Brug godkendt dokumentation. Kun denne åbne session har adgang til registreringerne. En midlertidig oversigt udløber efter 15 minutter. Lukning, genindlæsning eller kontoskift sletter adgangen. Foropladning kræver træning og lokal instruks. Timere og påmindelser er baseret på dine registreringer og skal kontrolleres mod gældende lokale retningslinjer, klinisk vurdering og medicinsk ledelse.";

export default function CardiacResusLanding() {
  const dialogInsets = useDialogInsets(18);
  const router = useRouter();
  const { snapshot, captureFocus } = useArrestSession();
  const activeSession = snapshot.active?.session ?? null;
  const { now, uncertain } = useArrestClock(Boolean(activeSession));
  const [clearRevision, setClearRevision] = useState<number | null>(null);
  const [startError, setStartError] = useState("");
  const opening = useRef(false);
  const [showSafetyInformation, setShowSafetyInformation] = useState(false);
  useFocusEffect(useCallback(() => {
    opening.current = false;
    setStartError("");
    setClearRevision(null);
  }, []));

  const startSession = async () => {
    if (opening.current) return;
    opening.current = true;
    const stillFocused = captureFocus();
    setStartError("");
    try {
      const current = snapshot.active ?? await arrestStore.start(snapshot, stillFocused);
      if (!stillFocused() || current !== arrestStore.snapshot().active) return;
      hapticSuccess();
      router.push("/tools/assessment-tools/cardiac-resus/session" as Href);
    } catch {
      opening.current = false;
      if (stillFocused()) setStartError("Kan ikke starte sikkert. Kontrollér andre åbne faner. Hvis browseren ikke understøtter sessionslås, brug godkendt alternativ.");
    }
  };

  const clearSession = () => {
    if (!snapshot.active || clearRevision !== snapshot.active.revision) return;
    try {
      arrestStore.clearActive(snapshot.active);
      hapticReset();
    } catch {
      setStartError("Sessionen er ændret. Kontrollér den aktive session.");
    }
    setClearRevision(null);
  };

  const actionState = getCardiacLandingActionState(activeSession, false);
  const summary = useMemo(
    () => activeSession ? getCardiacLandingSummary(activeSession, now) : null,
    [activeSession, now],
  );
  const formatTime = (value: string) => new Date(value).toLocaleTimeString("da-DK", { hour: "2-digit", minute: "2-digit" });
  const summaryItems = summary ? [
    { label: "Session startet", value: formatTime(summary.sessionStartedAt) },
    { label: "Stød", value: String(summary.shockCount) },
    { label: "Adrenalin", value: String(summary.adrenalineCount) },
    { label: "Forløbet tid", value: formatElapsed(summary.elapsedSeconds) },
    ...(summary.outcome && summary.outcomeOccurredAt ? [
      { label: "Resultat", value: summary.outcome.toUpperCase() },
      { label: "Registreret", value: formatTime(summary.outcomeOccurredAt) },
    ] : []),
  ] : [];

  return (
    <Background>
      <Screen>
        <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 24 }}>
          <ToolPageHeader
            title="Hjertestop"
            actionLabel="Information om Hjertestop"
            actionDisplayLabel="ⓘ"
            onAction={() => setShowSafetyInformation(true)}
          />

          <View style={{ gap: 10 }}>
              <Subtle>Kun i hukommelsen. Lukning, genindlæsning eller logud sletter sessionen. Brug godkendt dokumentation.</Subtle>
              {snapshot.latest ? <Subtle>Ny session fjerner den midlertidige oversigt.</Subtle> : null}
              {uncertain && activeSession ? <Text accessibilityRole="alert" style={{ color: theme.colors.warn }}>Tidsafvigelse. Kontrollér tider mod en anden tidskilde.</Text> : null}
              <ToolActionButton label={actionState.primaryLabel} onPress={startSession} />
              {startError ? <Text accessibilityRole="alert" style={{ color: theme.colors.warn }}>{startError}</Text> : null}
              {actionState.showClear ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Ryd aktiv session" onPress={() => setClearRevision(snapshot.active?.revision ?? null)} style={({ pressed }) => ({ minHeight: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.65 : 1 })}>
                  <Text style={{ color: theme.colors.danger, fontWeight: "800" }}>Ryd</Text>
                </Pressable>
              ) : null}
              {summary ? (
                <View accessibilityLabel="Aktiv session" style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 18, rowGap: 14, paddingTop: 6 }}>
                  {summaryItems.map((item) => (
                    <View key={item.label} style={{ width: "47%", minWidth: 0, gap: 2 }}>
                      <Text style={{ color: theme.colors.mutedText, fontSize: 12, fontWeight: "700" }}>{item.label}</Text>
                      <Text style={{ color: theme.colors.text, fontSize: 19, fontWeight: "900" }}>{item.value}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {!activeSession ? <WatchQrImport /> : null}
              {snapshot.latest ? (
                <Pressable accessibilityRole="link" onPress={() => router.push("/tools/assessment-tools/cardiac-resus/summary" as Href)} style={({ pressed }) => ({ alignSelf: "center", minHeight: 44, justifyContent: "center", opacity: pressed ? 0.65 : 1 })}>
                  <Text style={{ color: theme.colors.accentMuted, fontWeight: "700" }}>Midlertidig oversigt</Text>
                </Pressable>
              ) : null}
          </View>
        </ScrollView>
        <Modal visible={showSafetyInformation} transparent animationType="fade" onRequestClose={() => setShowSafetyInformation(false)}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", ...dialogInsets, paddingVertical: 18, backgroundColor: "rgba(5,7,5,0.86)" }}>
            <View accessibilityViewIsModal style={{ width: "100%", maxWidth: 520, alignSelf: "center", borderRadius: 18, borderWidth: 1, borderColor: theme.colors.cardBorder, backgroundColor: theme.colors.card, padding: 20, gap: 14 }}>
              <Title style={{ fontSize: 21 }}>Om Hjertestop</Title>
              <Text style={{ color: theme.colors.mutedText, fontSize: 14, lineHeight: 21 }}>{SAFETY_TEXT}</Text>
              <ToolActionButton tone="secondary" label="Luk" onPress={() => setShowSafetyInformation(false)} />
            </View>
          </ScrollView>
        </Modal>
        {snapshot.active && snapshot.active.revision === clearRevision ? (
          <ActionOverlay>
            <Title style={{ fontSize: 21 }}>Ryd aktiv session?</Title>
            <Text style={{ color: theme.colors.text, lineHeight: 21 }}>
              Den aktive session slettes fra hukommelsen og kan ikke gendannes.
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Bekræft ryd session" onPress={clearSession} style={({ pressed }) => ({ minHeight: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,123,114,0.48)", backgroundColor: "rgba(255,123,114,0.12)", opacity: pressed ? 0.6 : 1 })}>
              <Text style={{ color: theme.colors.danger, fontWeight: "900" }}>Ryd session</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Annuller ryd session" onPress={() => setClearRevision(null)} style={({ pressed }) => ({ minHeight: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.65 : 1 })}>
              <Text style={{ color: theme.colors.accentMuted, fontWeight: "800" }}>Annuller</Text>
            </Pressable>
          </ActionOverlay>
        ) : null}
      </Screen>
    </Background>
  );
}
