import { type Href, useFocusEffect, useRouter, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { getCorrectedArrestEventIds, summarizeArrestSession } from "../../../../src/domain/cardiac-resus/session";
import { formatArrestClock, formatArrestEventLabel, formatArrestMinuteOffset, formatElapsed, getArrestHandover } from "../../../../src/features/cardiac-resus/presentation";
import { useArrestSession } from "../../../../src/features/cardiac-resus/useArrestSession";
import { arrestStore } from "../../../../src/services/cardiacResusStorage";
import { Background } from "../../../../src/ui/Background";
import { CollapsibleCard } from "../../../../src/ui/CollapsibleCard";
import { Screen, Subtle, Title } from "../../../../src/ui/Ui";
import { ToolActionButton, ToolPageHeader, ToolSectionLabel, ToolSurface } from "../../../../src/ui/ToolSurface";
import { theme } from "../../../../src/ui/theme";

export default function CardiacResusSummary() {
  const router = useRouter();
  const { source } = useLocalSearchParams<{ source?: string }>();
  const { snapshot, captureFocus } = useArrestSession();
  const fromWatch = source === "watch";
  // Malformed exercise links may never fall back to a clinical handover.
  const record = fromWatch ? snapshot.watch : source === undefined ? snapshot.latest : null;
  const session = record?.session;
  const [error, setError] = useState("");
  const [resuming, setResuming] = useState(false);
  const [confirmRevision, setConfirmRevision] = useState<number | null>(null);
  const opening = useRef(false);
  useFocusEffect(useCallback(() => {
    opening.current = false;
    setResuming(false);
    setError("");
    setConfirmRevision(null);
  }, []));
  const back = () => router.replace("/tools/assessment-tools/cardiac-resus" as Href);
  if (!session || !record) return (
    <Background><Screen style={{ justifyContent: "center" }}><ToolSurface>
      <Title style={{ fontSize: 20 }}>Ingen tilgængelig oversigt</Title>
      <Subtle>Oversigter er midlertidige. Kontrollér den aktive session eller brug godkendt dokumentation.</Subtle>
      <ToolActionButton label="Tilbage til Hjertestop" onPress={back} />
    </ToolSurface></Screen></Background>
  );

  const summary = summarizeArrestSession(session);
  const correctedEventIds = getCorrectedArrestEventIds(session);
  const handover = getArrestHandover(session);
  const clock = (event: {occurredAt:string} | null) => event ? formatArrestClock(event.occurredAt) : "Ikke registreret";
  const outcome = handover.outcome?.type === "rosc" ? "ROSC" : handover.outcome?.type === "mors" ? "MORS" : handover.outcome?.type === "re_arrest" ? "Re-arrest" : "Ikke registreret";
  const rows = [
    {label:"Stød",count:summary.shockCount,color:"#F4C542",detail:`VF ${summary.shockVfCount} · pVT ${summary.shockPvtCount}`,last:handover.lastShock,first:handover.firstShock},
    {label:"Adrenalin",count:summary.adrenalineCount,color:"#60A9FF",detail:"Registrerede administrationer",last:handover.lastAdrenaline,first:null},
    {label:"Amiodaron",count:summary.amiodaroneCount,color:"#C49AF5",detail:"Registrerede administrationer",last:handover.lastAmiodarone,first:null},
  ];
  const resumeSession = async () => {
    if (opening.current || fromWatch || snapshot.latest !== record) return;
    opening.current = true;
    const stillFocused = captureFocus();
    setResuming(true);
    setError("");
    try {
      const current = await arrestStore.resume(snapshot, stillFocused);
      if (stillFocused() && arrestStore.snapshot().active === current) {
        router.replace("/tools/assessment-tools/cardiac-resus/session" as Href);
      }
    } catch {
      opening.current = false;
      if (!stillFocused()) return;
      setResuming(false);
      setError("Kan ikke genoptage sikkert. Kontrollér andre åbne faner og oversigtens gyldighed. Ingen aktiv session overskrives.");
    }
  };
  const clear = () => {
    if (confirmRevision !== record.revision) return;
    try {
      arrestStore.clearSummary(record);
      back();
    } catch {
      setError("Oversigten er ændret. Kontrollér den igen.");
    }
  };
  return (
    <Background>
      <Screen>
        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 28 }}>
          <ToolPageHeader title="Hjertestopoversigt" badge={fromWatch ? "SIMULATION · Ur" : undefined} subtitle={fromWatch ? "Kun øvelse. Må ikke bruges i PPJ." : "Kun i hukommelsen i op til 15 minutter. Brug godkendt dokumentation."} />
          {!fromWatch && arrestStore.time().uncertain ? <Text accessibilityRole="alert" style={{ color: theme.colors.warn }}>Tidsafvigelse. Kontrollér varighed og hændelsestider mod en anden tidskilde.</Text> : null}
          {error ? <Text accessibilityRole="alert" style={{ color: theme.colors.warn }}>{error}</Text> : null}
          {!fromWatch ? <ToolActionButton disabled={resuming} label={resuming ? "Genoptager…" : "Genoptag hjertestop"} onPress={() => void resumeSession()} /> : null}
          <ToolSurface tone="accent">
            <ToolSectionLabel>Forløb</ToolSectionLabel>
            <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:12}}>
              <View style={{flex:1,gap:3}}><Text style={{color:theme.colors.mutedText,fontSize:13}}>Registreret varighed</Text><Text style={{color:theme.colors.headingAccent,fontSize:36,fontWeight:"900",fontVariant:["tabular-nums"]}}>{formatElapsed(summary.durationSeconds)}</Text></View>
              <View style={{gap:4,alignItems:"flex-end"}}><Text style={{color:theme.colors.text,fontWeight:"800"}}>Start {formatArrestClock(session.startedAt)}</Text><Text style={{color:theme.colors.mutedText}}>Slut {session.endedAt ? formatArrestClock(session.endedAt) : "—"}</Text></View>
            </View>
            <View style={{borderTopWidth:1,borderColor:theme.colors.divider,paddingTop:10,flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8}}>
              <Text style={{color:theme.colors.mutedText,fontWeight:"700"}}>Registreret udfald</Text><Text style={{color:outcome==="ROSC"?theme.colors.ok:outcome==="MORS"?theme.colors.danger:theme.colors.text,fontSize:16,fontWeight:"900"}}>{outcome}{handover.outcome ? " · "+clock(handover.outcome) : ""}</Text>
            </View>
          </ToolSurface>
          <ToolSurface>
            <ToolSectionLabel>Stød og medicin</ToolSectionLabel>
            {rows.map(row=><View key={row.label} style={{flexDirection:"row",alignItems:"center",gap:12,paddingVertical:11,borderBottomWidth:1,borderColor:theme.colors.divider}}>
              <View style={{width:44,alignItems:"center"}}><Text style={{color:row.color,fontSize:32,fontWeight:"900",fontVariant:["tabular-nums"]}}>{row.count}</Text></View>
              <View style={{flex:1,gap:3}}><Text style={{color:theme.colors.text,fontSize:16,fontWeight:"900"}}>{row.label}</Text><Text style={{color:theme.colors.mutedText,fontSize:12}}>{row.detail}</Text>{row.first?<Text style={{color:theme.colors.mutedText,fontSize:12}}>Første {clock(row.first)}</Text>:null}</View>
              <View style={{alignItems:"flex-end",gap:3}}><Text style={{color:theme.colors.mutedText,fontSize:11}}>Senest</Text><Text style={{color:theme.colors.text,fontSize:15,fontWeight:"800"}}>{row.last?clock(row.last):"—"}</Text></View>
            </View>)}
            <View style={{flexDirection:"row",justifyContent:"space-between",gap:10}}><Text style={{color:theme.colors.mutedText}}>Rytmetjek uden stød</Text><Text style={{color:theme.colors.text,fontWeight:"900"}}>{handover.noShock.length}</Text></View>
            <Text style={{color:theme.colors.mutedText,fontSize:12}}>Registreringer, ikke doser.</Text>
          </ToolSurface>
          <ToolSurface>
            <ToolSectionLabel>{fromWatch ? "Øvelse · nøglehændelser" : "Overlevering · nøglehændelser"}</ToolSectionLabel>
            {handover.relevant.length?handover.relevant.map(event=><View key={event.id} style={{flexDirection:"row",alignItems:"flex-start",gap:12,paddingVertical:6,borderBottomWidth:1,borderColor:theme.colors.divider}}><Text style={{color:theme.colors.text,fontWeight:"800",fontVariant:["tabular-nums"],width:54}}>{formatArrestClock(event.occurredAt)}</Text><View style={{flex:1,gap:2}}><Text style={{color:theme.colors.text,fontWeight:"700"}}>{formatArrestEventLabel(event)}</Text></View><Text style={{color:theme.colors.accentMuted,fontSize:12}}>{formatArrestMinuteOffset(event.elapsedSeconds)}</Text></View>):<Subtle>Ingen nøglehændelser registreret.</Subtle>}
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
                <View style={{ flex: 1 }}><Text style={{ color: theme.colors.text, fontWeight: "700", textDecorationLine: corrected ? "line-through" : "none" }}>{formatArrestEventLabel(event)}</Text>{corrected ? <Subtle>Rettet · medregnes ikke</Subtle> : null}{event.note && event.type === "event_correction" ? <Subtle>{event.note}</Subtle> : null}</View>
              </View>
            );})}
          </CollapsibleCard>
          {confirmRevision === record.revision ? <>
            <Subtle>Oversigten kan ikke gendannes efter sletning.</Subtle>
            <ToolActionButton tone="secondary" label="Bekræft sletning" onPress={clear} />
            <ToolActionButton tone="secondary" label="Annuller" onPress={() => setConfirmRevision(null)} />
          </> : <ToolActionButton tone="secondary" label="Slet oversigt" onPress={() => setConfirmRevision(record.revision)} />}
          <ToolActionButton tone="secondary" label="Tilbage til Hjertestop" onPress={back} />
        </ScrollView>
      </Screen>
    </Background>
  );
}
