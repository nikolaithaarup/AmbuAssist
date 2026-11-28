import { type Href, useFocusEffect, useRouter, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { getCorrectedArrestEventIds, resumeArrestSession, summarizeArrestSession, type ArrestSession } from "../../../../src/domain/cardiac-resus/session";
import { formatArrestClock, formatArrestEventLabel, formatArrestMinuteOffset } from "../../../../src/features/cardiac-resus/presentation";
import { getLatestArrestSession, getLatestWatchSession, isWatchTestSession, saveActiveArrestSession } from "../../../../src/services/cardiacResusStorage";
import { Background } from "../../../../src/ui/Background";
import { CollapsibleCard } from "../../../../src/ui/CollapsibleCard";
import { Screen, Subtle, Title } from "../../../../src/ui/Ui";
import { ToolActionButton, ToolPageHeader, ToolSectionLabel, ToolSurface } from "../../../../src/ui/ToolSurface";
import { theme } from "../../../../src/ui/theme";

export default function CardiacResusSummary() {
  const router = useRouter();
  const { source } = useLocalSearchParams<{ source?: string }>();
  const fromWatch = source === "watch";
  const [session, setSession] = useState<ArrestSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [resuming, setResuming] = useState(false);

  useFocusEffect(useCallback(() => {
    let mounted = true;
    setLoading(true);
    setSession(null);
    (fromWatch ? getLatestWatchSession() : getLatestArrestSession()).then((latest) => { if (mounted) setSession(latest); }).catch(() => { if (mounted) setSession(null); }).finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [fromWatch]));

  if (loading) return <Background><Screen style={{ justifyContent: "center" }}><ActivityIndicator color={theme.colors.accent} /></Screen></Background>;

  if (!session) return (
    <Background><Screen style={{ justifyContent: "center" }}><ToolSurface><Title style={{ fontSize: 20 }}>Ingen afsluttet session</Title><Subtle>Der er endnu ingen lokal hjertestopoversigt.</Subtle><Pressable onPress={() => router.replace("/tools/assessment-tools/cardiac-resus" as Href)}><Text style={{ color: theme.colors.accentMuted, fontWeight: "800" }}>Tilbage til Hjertestop</Text></Pressable></ToolSurface></Screen></Background>
  );

  const summary = summarizeArrestSession(session);
  const correctedEventIds = getCorrectedArrestEventIds(session);
  const latestOutcome = summary.latestOutcome === "rosc" ? "ROSC" : summary.latestOutcome === "mors" ? "MORS" : "Ikke registreret";
  const summaryRows = [
    ["Varighed", Math.floor(summary.durationSeconds / 60) + " min", undefined],
    ["Stød", String(summary.shockCount), `VF ${summary.shockVfCount} · pVT ${summary.shockPvtCount}`],
    ["Adrenalin", String(summary.adrenalineCount), undefined],
    ["Amiodaron", String(summary.amiodaroneCount), undefined],
    ["Udfald", latestOutcome, summary.hasRosc && summary.hasMors ? "ROSC og MORS registreret" : undefined],
    ["Hændelser", String(summary.totalRecordedEvents), undefined],
  ] as const;
  const resumeSession = async () => {
    if (resuming || fromWatch || isWatchTestSession(session)) return;
    setResuming(true);
    try {
      await saveActiveArrestSession(resumeArrestSession(session));
      router.replace("/tools/assessment-tools/cardiac-resus/session" as Href);
    } catch {
      setResuming(false);
      Alert.alert("Sessionen kunne ikke genoptages", "Den aktive session kunne ikke gemmes lokalt.");
    }
  };
  return (
    <Background>
      <Screen>
        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 28 }}>
          <ToolPageHeader title="Hjertestopoversigt" subtitle={fromWatch ? "Apple Watch · testversion · lokalt gemt" : "Lokalt gemt på denne enhed"} />
          <ToolSurface tone="accent">
            <ToolSectionLabel>{"Kl. " + formatArrestClock(session.startedAt) + " – " + formatArrestClock(session.endedAt ?? session.startedAt)}</ToolSectionLabel>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {summaryRows.map(([label, value, detail]) => (
                <View key={label} style={{ minWidth: 112, flexBasis: "30%", flexGrow: 1, gap: 3, paddingVertical: 10, paddingHorizontal: 11, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.035)" }}>
                  <Text style={{ color: theme.colors.mutedText, fontSize: 12, fontWeight: "700" }}>{label}</Text>
                  <Text style={{ color: theme.colors.text, fontSize: 20, fontWeight: "900" }}>{value}</Text>
                  {detail ? <Subtle>{detail}</Subtle> : null}
                </View>
              ))}
            </View>
          </ToolSurface>
          <CollapsibleCard title="Hændelseslog" subtitle={`${session.events.length} registreringer · rettelser bevares`}>
            {[...session.events].sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()).map((event) => {
              const corrected = correctedEventIds.has(event.id);
              return (
              <View key={event.id} accessibilityLabel={corrected ? `${formatArrestEventLabel(event)}. Rettet og ikke medregnet.` : undefined} style={{ flexDirection: "row", gap: 10, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: theme.colors.divider, opacity: corrected ? 0.58 : 1 }}>
                <View style={{ minWidth: 69, gap: 2 }}>
                  <Text style={{ color: theme.colors.text, fontWeight: "900", fontSize: 15, fontVariant: ["tabular-nums"] }}>{formatArrestClock(event.occurredAt)}</Text>
                  <Text style={{ color: theme.colors.accentMuted, fontWeight: "700", fontSize: 12, fontVariant: ["tabular-nums"] }}>{formatArrestMinuteOffset(event.elapsedSeconds)}</Text>
                </View>
                <View style={{ flex: 1 }}><Text style={{ color: theme.colors.text, fontWeight: "700", textDecorationLine: corrected ? "line-through" : "none" }}>{formatArrestEventLabel(event)}</Text>{corrected ? <Subtle>Rettet · medregnes ikke</Subtle> : null}{event.note ? <Subtle>{event.note}</Subtle> : null}</View>
              </View>
            );})}
          </CollapsibleCard>
          {fromWatch || isWatchTestSession(session) ? <ToolActionButton tone="secondary" label="Tilbage til Hjertestop" onPress={() => router.replace("/tools/assessment-tools/cardiac-resus" as Href)} /> : <ToolActionButton disabled={resuming} label={resuming ? "Genoptager…" : "Genoptag hjertestop"} onPress={() => void resumeSession()} />}
        </ScrollView>
      </Screen>
    </Background>
  );
}
