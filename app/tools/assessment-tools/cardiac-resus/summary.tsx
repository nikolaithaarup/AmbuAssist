import { type Href, useFocusEffect, useRouter, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { getCorrectedArrestEventIds, resumeArrestSession, summarizeArrestSession, type ArrestSession } from "../../../../src/domain/cardiac-resus/session";
import { formatArrestClock, formatArrestEventLabel, formatArrestMinuteOffset, formatElapsed, getArrestHandover } from "../../../../src/features/cardiac-resus/presentation";
import { clinicalSessionGeneration, clearLatestArrestSession, getLatestArrestSession, getLatestWatchSession, isWatchTestSession, saveActiveArrestSession } from "../../../../src/services/cardiacResusStorage";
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
  const sessionGeneration = useRef(clinicalSessionGeneration());

  useFocusEffect(useCallback(() => {
    let mounted = true;
    setLoading(true);
    setSession(null);
    const read = fromWatch ? getLatestWatchSession : getLatestArrestSession;
    const update = () => read().then(latest => {
      if (mounted) setSession(latest);
    }).catch(() => { if (mounted) setSession(null); }).finally(() => { if (mounted) setLoading(false); });
    void update();
    const timer = setInterval(update, 1000);
    return () => { mounted = false; clearInterval(timer); setSession(null); };
  }, [fromWatch]));

  if (loading) return <Background><Screen style={{ justifyContent: "center" }}><ActivityIndicator color={theme.colors.accent} /></Screen></Background>;

  if (!session) return (
    <Background><Screen style={{ justifyContent: "center" }}><ToolSurface><Title style={{ fontSize: 20 }}>Ingen afsluttet session</Title><Subtle>Oversigten er slettet, udløbet eller ikke oprettet.</Subtle><Pressable onPress={() => router.replace("/tools/assessment-tools/cardiac-resus" as Href)}><Text style={{ color: theme.colors.accentMuted, fontWeight: "800" }}>Tilbage til Hjertestop</Text></Pressable></ToolSurface></Screen></Background>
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
    if (resuming || fromWatch || isWatchTestSession(session)) return;
    setResuming(true);
    try {
      const current = await getLatestArrestSession();
      if (!current || current.id !== session.id) throw new Error("Oversigten er udløbet");
      await saveActiveArrestSession(resumeArrestSession(current), sessionGeneration.current);
      router.replace("/tools/assessment-tools/cardiac-resus/session" as Href);
    } catch {
      setResuming(false);
      Alert.alert("Sessionen kunne ikke genoptages", "Oversigten er ikke længere tilgængelig eller en anden session er aktiv.");
    }
  };
  return (
    <Background>
      <Screen>
        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 28 }}>
          <ToolPageHeader title="Hjertestopoversigt" subtitle={fromWatch ? "Ur · øvelse" : "Midlertidig oversigt"} />
          <Subtle>Kun i hukommelsen. Oversigten slettes efter 15 minutter, ved lukning, genindlæsning eller logud. Anvend regionens godkendte journalføring.</Subtle>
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
            <ToolSectionLabel>Overlevering · nøglehændelser</ToolSectionLabel>
            {handover.relevant.length?handover.relevant.map(event=><View key={event.id} style={{flexDirection:"row",alignItems:"flex-start",gap:12,paddingVertical:6,borderBottomWidth:1,borderColor:theme.colors.divider}}><Text style={{color:theme.colors.text,fontWeight:"800",fontVariant:["tabular-nums"],width:54}}>{formatArrestClock(event.occurredAt)}</Text><View style={{flex:1,gap:2}}><Text style={{color:theme.colors.text,fontWeight:"700"}}>{formatArrestEventLabel(event)}</Text>{event.note&&!event.note.includes("SIMULATION")&&!event.note.startsWith("Stød ikke afgivet")?<Subtle>{event.note}</Subtle>:null}</View><Text style={{color:theme.colors.accentMuted,fontSize:12}}>{formatArrestMinuteOffset(event.elapsedSeconds)}</Text></View>):<Subtle>Ingen nøglehændelser registreret.</Subtle>}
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
                <View style={{ flex: 1 }}><Text style={{ color: theme.colors.text, fontWeight: "700", textDecorationLine: corrected ? "line-through" : "none" }}>{formatArrestEventLabel(event)}</Text>{corrected ? <Subtle>Rettet · medregnes ikke</Subtle> : null}{event.note && event.note !== "Ur · SIMULATION" ? <Subtle>{event.note.replace(" · Ur · SIMULATION","")}</Subtle> : null}</View>
              </View>
            );})}
          </CollapsibleCard>
          {!fromWatch && !isWatchTestSession(session) ? <ToolActionButton disabled={resuming} label={resuming ? "Genoptager…" : "Genoptag hjertestop"} onPress={() => void resumeSession()} /> : null}
          <ToolActionButton tone="secondary" label="Slet oversigt og afslut" onPress={() => {
            void clearLatestArrestSession(fromWatch).then(() => {
              setSession(null);
              router.replace("/tools/assessment-tools/cardiac-resus" as Href);
            });
          }} />
        </ScrollView>
      </Screen>
    </Background>
  );
}
