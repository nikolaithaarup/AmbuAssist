import { type Href, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import {
  addArrestEvent,
  adjustManualArrestEventMinute,
  addAdrenalineTimerResetEvent,
  addCycleTimerResetEvent,
  addShockEvent,
  addNoShockEvent,
  correctLatestManualArrestEvent,
  getAdrenalineReminderSeconds,
  findLatestAdrenalineTimerAnchorEvent,
  findLatestCorrectableArrestEvent,
  getCorrectedArrestEventIds,
  getCycleDisplayState,
  getElapsedSeconds,
  getSecondsSinceAdrenalineTimerAnchor,
  isAdrenalineReminderDue,
  type ArrestEventType,
  type ArrestSession,
} from "../../../../src/domain/cardiac-resus/session";
import { formatArrestClock, formatArrestEventLabel, formatArrestMinuteOffset, formatElapsed, VISIBLE_EVENT_BUTTONS, type EventButtonCategory } from "../../../../src/features/cardiac-resus/presentation";
import { MinuteRuler } from "../../../../src/features/cardiac-resus/MinuteRuler";
import { ActionOverlay } from "../../../../src/features/cardiac-resus/ActionOverlay";
import { useArrestClock, useArrestSession } from "../../../../src/features/cardiac-resus/useArrestSession";
import { arrestStore } from "../../../../src/services/cardiacResusStorage";
import { Background } from "../../../../src/ui/Background";
import { hapticSuccess, hapticToolOpen } from "../../../../src/ui/haptics";
import { Screen, Subtle, Title } from "../../../../src/ui/Ui";
import { ToolActionButton, ToolSectionLabel, ToolSurface } from "../../../../src/ui/ToolSurface";
import { useResponsiveLayout } from "../../../../src/ui/responsive";
import { theme } from "../../../../src/ui/theme";

const EVENT_BUTTON_COLORS: Record<EventButtonCategory, { background: string; border: string; text: string }> = {
  shock: { background: "#F4C542", border: "#F4C542", text: "#17160D" },
  medication: { background: "#2679D3", border: "#2679D3", text: "#FFFFFF" },
  airway: { background: "#168A9B", border: "#168A9B", text: "#FFFFFF" },
  "outcome-success": { background: "#26B46E", border: "#26B46E", text: "#0B2516" },
  "outcome-danger": { background: "#D9434D", border: "#D9434D", text: "#FFFFFF" },
  other: { background: "#526778", border: "#526778", text: "#FFFFFF" },
};

type SessionDialog = "end" | "shock" | "noShock" | "rosc" | "mors" | "correct" | "cycleReset" | "adrenalineReset" | "eventTime" | null;

export default function ActiveCardiacResusSession() {
  const router = useRouter();
  const { isExpanded } = useResponsiveLayout();
  const { snapshot } = useArrestSession();
  const active = snapshot.active;
  const session = active?.session;
  const { now, uncertain } = useArrestClock(Boolean(active));
  const { width, height } = useWindowDimensions();
  const split = isExpanded || (width >= 650 && width > height);
  const [showAllEvents, setShowAllEvents] = useState(false);
  const [ending, setEnding] = useState(false);
  const [modal, setModal] = useState<{ kind: SessionDialog; revision?: number } | null>(null);
  const dialog = active && modal?.revision === active.revision ? modal.kind : null;
  const setDialog = (kind: SessionDialog) => setModal(kind && { kind, revision: active?.revision });
  const [actionError, setActionError] = useState("");
  const [selectedMinutes, setSelectedMinutes] = useState(0);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  useFocusEffect(useCallback(() => () => {
    setModal(null);
    setEnding(false);
    setActionError("");
    setShowAllEvents(false);
    setEditingEventId(null);
  }, []));

  const elapsed = session ? getElapsedSeconds(session.startedAt, now) : 0;
  const cycleState = session ? getCycleDisplayState(session, now) : {
    cycleNumber: 1,
    elapsedInCycleSeconds: 0,
    remainingSeconds: 120,
    progress: 0,
    prechargeCueActive: false,
  };
  const secondsSinceAdrenaline = session ? getSecondsSinceAdrenalineTimerAnchor(session, now) : null;
  const adrenalineTimerAnchor = session ? findLatestAdrenalineTimerAnchorEvent(session) : null;
  const adrenalineReminderSeconds = session ? getAdrenalineReminderSeconds(session) : 240;
  const adrenalineReminderDue = session && !uncertain ? isAdrenalineReminderDue(session, now) : false;
  const adrenalineProgress = secondsSinceAdrenaline === null
    ? 0
    : Math.min(1, secondsSinceAdrenaline / adrenalineReminderSeconds);
  const displayedEvents = useMemo(
    () => {
      const chronological = [...(session?.events ?? [])].sort(
        (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
      );
      if (showAllEvents) return chronological;
      const corrected = session ? getCorrectedArrestEventIds(session) : new Set<string>();
      return chronological.filter((event) => !corrected.has(event.id) && event.type !== "event_correction").slice(0, 3);
    },
    [session, showAllEvents],
  );
  const correctedEventIds = useMemo(
    () => session ? getCorrectedArrestEventIds(session) : new Set<string>(),
    [session],
  );
  const latestCorrectableEvent = useMemo(
    () => session ? findLatestCorrectableArrestEvent(session) : null,
    [session],
  );

  const commitSessionUpdate = (
    update: (current: ArrestSession, at: number) => ArrestSession,
    failureMessage: string,
  ): boolean => {
    if (!active || ending) return false;
    try {
      if (!arrestStore.update(active, update)) {
        setActionError("Ingen ny registrering. Kontrollér seneste hændelse.");
        return false;
      }
    } catch {
      setActionError(failureMessage + " Kontrollér den aktive session.");
      return false;
    }
    setActionError("");
    hapticToolOpen();
    return true;
  };

  const recordEvent = (type: ArrestEventType) => {
    commitSessionUpdate(
      (current, at) => addArrestEvent(current, type, at),
      "Hændelsen kunne ikke registreres.",
    );
  };

  const recordShock = () => {
    setActionError("");
    setDialog("shock");
  };

  const recordShockRhythm = (rhythm: "VF" | "pVT") => {
    if (commitSessionUpdate(
      (current, at) => addShockEvent(current, rhythm, at),
      "Hændelsen kunne ikke registreres.",
    )) setDialog(null);
  };

  const recordNoShock = (rhythm: "ASYS" | "PEA") => {
    if (commitSessionUpdate((current, at) => addNoShockEvent(current, at, rhythm), "Hændelsen kunne ikke registreres.")) setDialog(null);
  };

  const resetCycleTimer = () => {
    commitSessionUpdate(
      (current, at) => addCycleTimerResetEvent(current, at, selectedMinutes),
      "Cyklustimeren kunne ikke registreres.",
    );
    setDialog(null);
  };

  const resetAdrenalineTimer = () => {
    commitSessionUpdate(
      (current, at) => addAdrenalineTimerResetEvent(current, at, selectedMinutes),
      "Adrenalin-timeren kunne ikke registreres.",
    );
    setDialog(null);
  };

  const correctLatestEvent = () => {
    commitSessionUpdate(
      (current, at) => correctLatestManualArrestEvent(current, at),
      "Rettelsen kunne ikke registreres.",
    );
    setDialog(null);
  };

  const finishSession = (outcome?: "rosc" | "mors") => {
    if (!active || ending) return;
    try {
      arrestStore.finish(active, outcome);
    } catch {
      setActionError("Sessionen kunne ikke afsluttes. Kontrollér den aktive session.");
      return;
    }
    setEnding(true);
    hapticSuccess();
    router.replace("/tools/assessment-tools/cardiac-resus/summary" as Href);
  };

  const openTimerAdjustment = (kind: "cycleReset" | "adrenalineReset") => {
    const current = session;
    if (!current) return;
    const elapsedSeconds = kind === "cycleReset"
      ? getCycleDisplayState(current, arrestStore.time().now).elapsedInCycleSeconds
      : getSecondsSinceAdrenalineTimerAnchor(current, arrestStore.time().now) ?? 0;
    setSelectedMinutes(Math.max(0, Math.min(kind === "cycleReset" ? 3 : 10, Math.floor(elapsedSeconds / 60))));
    setActionError("");
    setDialog(kind);
  };

  const openEventTime = (eventId: string, elapsedSeconds: number) => {
    setEditingEventId(eventId);
    setSelectedMinutes(Math.max(0, Math.floor(elapsedSeconds / 60)));
    setActionError("");
    setDialog("eventTime");
  };

  const saveEventTime = () => {
    if (!editingEventId) return;
    if (commitSessionUpdate(
      (current, at) => adjustManualArrestEventMinute(current, editingEventId, selectedMinutes, at),
      "Hændelsestiden kunne ikke registreres.",
    )) {
      setEditingEventId(null);
      setDialog(null);
    } else {
      setActionError("Tiden kunne ikke justeres.");
    }
  };

  const confirmOutcome = (outcome: "rosc" | "mors") => {
    setActionError("");
    setDialog(outcome);
  };

  const confirmEnd = () => {
    setActionError("");
    setDialog("end");
  };

  if (!session || !active) return <Background><Screen style={{ justifyContent: "center" }}>
    <ToolSurface>
      <Title style={{ fontSize: 20 }}>Ingen aktiv session</Title>
      <Subtle>En tidligere session kan ikke gendannes efter lukning, genindlæsning eller logud. Anvend regionens godkendte dokumentation.</Subtle>
      <ToolActionButton label="Tilbage til Hjertestop" onPress={() => router.replace("/tools/assessment-tools/cardiac-resus" as Href)} />
    </ToolSurface>
  </Screen></Background>;

  return (
    <Background>
      <Screen>
        <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 28 }}>
          {uncertain ? <Text accessibilityRole="alert" style={{ color: theme.colors.warn, fontWeight: "900" }}>
            Tidsafvigelse. Timere og tidspunkter er usikre. Kontrollér mod en anden tidskilde. Påmindelser er slået fra.
          </Text> : null}
          <View style={{ flexDirection: split ? "row" : "column", gap: 8 }}>
            <View style={{ flex: split ? 1 : undefined, gap: 5, minWidth: 0 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Justér HLR-cyklustimer" onPress={() => openTimerAdjustment("cycleReset")} style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}>
                <ToolSurface tone={!uncertain && cycleState.prechargeCueActive ? "danger" : "accent"} style={{ alignItems: "center", gap: 4 }}>
                  <View style={{ width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                    <ToolSectionLabel>HLR-cyklus {cycleState.cycleNumber}</ToolSectionLabel>
                    <Text style={{ color: theme.colors.mutedText, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] }}>Total {formatElapsed(elapsed)}</Text>
                  </View>
                  <Title style={{ fontSize: 54, lineHeight: 62, fontVariant: ["tabular-nums"] }}>{formatElapsed(cycleState.elapsedInCycleSeconds)}</Title>
                  <Text style={{ color: theme.colors.mutedText, fontSize: 13, fontWeight: "700" }}>{cycleState.remainingSeconds} sek. tilbage</Text>
                  {!uncertain && cycleState.prechargeCueActive ? <Text style={{ color: theme.colors.danger, fontWeight: "900", fontSize: 15, textAlign: "center" }}>Cyklus slutter snart · følg lokal instruks</Text> : null}
                  <View style={{ height: 8, width: "100%", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
                    <View style={{ height: "100%", width: `${cycleState.progress * 100}%`, backgroundColor: !uncertain && cycleState.prechargeCueActive ? theme.colors.danger : theme.colors.accent }} />
                  </View>
                  <Text style={{ color: theme.colors.accentMuted, fontSize: 12, fontWeight: "800" }}>Justér timer</Text>
                </ToolSurface>
              </Pressable>

              <Pressable accessibilityRole="button" accessibilityLabel="Justér adrenalin-timer" disabled={secondsSinceAdrenaline === null} onPress={() => openTimerAdjustment("adrenalineReset")} style={({ pressed }) => ({ opacity: pressed ? 0.78 : 1 })}>
                <ToolSurface tone={adrenalineReminderDue ? "warning" : "default"} style={{ gap: 4 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                    <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: "900" }}>Adrenalin</Text>
                    <Text style={{ color: adrenalineReminderDue ? theme.colors.warn : theme.colors.text, fontSize: 21, fontWeight: "900", fontVariant: ["tabular-nums"] }}>{secondsSinceAdrenaline === null ? "Ikke startet" : formatElapsed(secondsSinceAdrenaline)}</Text>
                  </View>
                  {secondsSinceAdrenaline === null ? <Subtle>Starter ved registrering af adrenalin.</Subtle> : <>
                    <View style={{ height: 6, width: "100%", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
                      <View style={{ height: "100%", width: `${adrenalineProgress * 100}%`, backgroundColor: adrenalineReminderDue ? theme.colors.warn : theme.colors.accent }} />
                    </View>
                    <Text style={{ color: adrenalineReminderDue ? theme.colors.warn : theme.colors.mutedText, fontSize: 13, fontWeight: adrenalineReminderDue ? "900" : "700" }}>{uncertain ? "Tid usikker" : adrenalineReminderDue ? "Kontrollér adrenalin efter lokale retningslinjer" : `Kontrol ved ca. ${formatElapsed(adrenalineReminderSeconds)}`}</Text>
                    {adrenalineTimerAnchor?.type === "adrenaline_timer_reset" ? <Subtle>Manuelt nulstillet</Subtle> : null}
                  </>}
                </ToolSurface>
              </Pressable>
            </View>

            <View style={{ flex: split ? 1 : undefined, gap: 5, minWidth: 0 }}>
              <ToolSurface>
                <Title style={{ fontSize: 19 }}>Registrér</Title>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 9 }}>
                  {VISIBLE_EVENT_BUTTONS.map((item) => {
                    const colors = EVENT_BUTTON_COLORS[item.category];
                    return <Pressable
                      key={item.type}
                      accessibilityRole="button"
                      accessibilityLabel={`Registrér ${item.label}`}
                      disabled={ending}
                      onPress={() => item.type === "shock_delivered" ? recordShock() : item.type === "rosc" || item.type === "mors" ? confirmOutcome(item.type) : recordEvent(item.type)}
                      style={({ pressed }) => ({ minHeight: 48, minWidth: 0, flexBasis: isExpanded ? "30%" : "47%", flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 9, borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, opacity: pressed || ending ? 0.7 : 1 })}
                    ><Text style={{ color: colors.text, fontWeight: "900", textAlign: "center", fontSize: 16 }}>{item.label}</Text></Pressable>;
                  })}
                </View>
                {actionError && !dialog ? <Text accessibilityRole="alert" style={{ color: theme.colors.danger, fontWeight: "700" }}>{actionError}</Text> : null}
              </ToolSurface>

              <View style={{ flexDirection: "row", gap: 9, alignItems: "stretch" }}>
                {latestCorrectableEvent ? <Pressable accessibilityRole="button" accessibilityLabel="Ret seneste" onPress={() => { setActionError(""); setDialog("correct"); }} style={({ pressed }) => ({ flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.65 : 1 })}>
                  <Text style={{ color: theme.colors.accentMuted, fontWeight: "900", textAlign: "center" }}>Ret seneste</Text>
                </Pressable> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Afslut session"
                disabled={ending}
                onPress={confirmEnd}
                style={({ pressed }) => ({ flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: "#D9434D", opacity: pressed || ending ? 0.7 : 1 })}
              >
                <Text style={{ color: "#FFFFFF", fontWeight: "900", fontSize: 15, textAlign: "center" }}>{ending ? "Afslutter…" : "Afslut session"}</Text>
              </Pressable>
              </View>
            </View>
          </View>
          <Subtle>Kun i hukommelsen. Du kan gå tilbage uden at afslutte. Genindlæsning eller logud sletter sessionen.</Subtle>
              <ToolSurface>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <Title style={{ fontSize: 19 }}>Seneste hændelser</Title>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAllEvents }} onPress={() => setShowAllEvents((current) => !current)} hitSlop={8} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}>
                    <Text style={{ color: theme.colors.accentMuted, fontWeight: "800" }}>{showAllEvents ? "Vis færre" : "Vis alle"}</Text>
                  </Pressable>
                </View>
                {displayedEvents.map((event) => {
                  const corrected = correctedEventIds.has(event.id);
                  return <View key={event.id} accessibilityLabel={corrected ? `${formatArrestEventLabel(event)}. Rettet og ikke medregnet.` : undefined} style={{ flexDirection: "row", gap: 10, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: theme.colors.divider, opacity: corrected ? 0.58 : 1 }}>
                    <View style={{ minWidth: 69, gap: 2 }}>
                      <Text style={{ color: theme.colors.text, fontWeight: "900", fontSize: 15, fontVariant: ["tabular-nums"] }}>{formatArrestClock(event.occurredAt)}</Text>
                      <Text style={{ color: theme.colors.accentMuted, fontWeight: "700", fontSize: 12, fontVariant: ["tabular-nums"] }}>{formatArrestMinuteOffset(event.elapsedSeconds)}</Text>
                    </View>
                    <View style={{ flex: 1 }}><Text style={{ color: theme.colors.text, fontWeight: "700", textDecorationLine: corrected ? "line-through" : "none" }}>{formatArrestEventLabel(event)}</Text>{corrected ? <Subtle>Rettet · medregnes ikke</Subtle> : null}{event.type === "event_correction" && event.note ? <Subtle>{event.note}</Subtle> : null}</View>
                    {event.source === "manual" && !corrected && event.type !== "event_correction" && event.type !== "cycle_timer_reset" && event.type !== "adrenaline_timer_reset" ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={"Justér tid for " + formatArrestEventLabel(event)}
                        onPress={() => openEventTime(event.id, event.elapsedSeconds)}
                        hitSlop={6}
                        style={({ pressed }) => ({ minWidth: 48, minHeight: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.65 : 1 })}
                      >
                        <Text style={{ color: theme.colors.accentMuted, fontWeight: "800", fontSize: 13 }}>Tid</Text>
                      </Pressable>
                    ) : null}
                  </View>;
                })}
              </ToolSurface>
        </ScrollView>
        {dialog ? (
          <ActionOverlay>
            {actionError ? <Text accessibilityRole="alert" style={{ color: theme.colors.danger, fontWeight: "700" }}>{actionError}</Text> : null}
            {dialog === "shock" ? (
              <>
                <Title style={{ fontSize: 21 }}>Rytmetjek / stød</Title>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  {(["VF", "pVT"] as const).map((rhythm) => (
                    <Pressable key={rhythm} onPress={() => recordShockRhythm(rhythm)} style={({ pressed }) => ({ flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", borderRadius: 14, borderWidth: 1, borderColor: "#F4C542", backgroundColor: "#F4C542", opacity: pressed ? 0.65 : 1 })}>
                      <Text style={{ color: "#17160D", fontWeight: "900", fontSize: 18 }}>{rhythm}</Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable onPress={() => setDialog("noShock")} style={{ minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: "#526778" }}><Text style={{color:"#fff",fontWeight:"900"}}>Intet stød</Text></Pressable>
                <Pressable onPress={() => setDialog(null)} style={({ pressed }) => ({ minHeight: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.65 : 1 })}><Text style={{ color: theme.colors.accentMuted, fontWeight: "800" }}>Annuller</Text></Pressable>
              </>
            ) : dialog === "noShock" ? (
              <>
                <Title style={{ fontSize: 21 }}>Intet stød · rytme</Title>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  {(["ASYS", "PEA"] as const).map((rhythm) => (
                    <Pressable key={rhythm} accessibilityRole="button" onPress={() => recordNoShock(rhythm)} style={({ pressed }) => ({ flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: "#526778", opacity: pressed ? 0.65 : 1 })}>
                      <Text style={{ color: "#fff", fontWeight: "900", fontSize: 18 }}>{rhythm}</Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable onPress={() => setDialog("shock")} style={({ pressed }) => ({ minHeight: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.65 : 1 })}><Text style={{ color: theme.colors.accentMuted, fontWeight: "800" }}>Annuller</Text></Pressable>
              </>
            ) : dialog === "correct" ? (
              <>
                <Title style={{ fontSize: 21 }}>Ret seneste registrering?</Title>
                <Text style={{ color: theme.colors.text, lineHeight: 21 }}>
                  Den seneste aktive brugerregistrering markeres som rettet. Historikken slettes ikke, og optællinger/timere ser bort fra den rettede registrering.
                </Text>
                <Pressable onPress={correctLatestEvent} style={({ pressed }) => ({ minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 14, borderWidth: 1, borderColor: "#2679D3", backgroundColor: "#2679D3", opacity: pressed ? 0.65 : 1 })}>
                  <Text style={{ color: theme.colors.text, fontWeight: "900" }}>Markér som rettet</Text>
                </Pressable>
                <Pressable onPress={() => setDialog(null)} style={({ pressed }) => ({ minHeight: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.65 : 1 })}>
                  <Text style={{ color: theme.colors.accentMuted, fontWeight: "800" }}>Annuller</Text>
                </Pressable>
              </>
            ) : dialog === "cycleReset" || dialog === "adrenalineReset" ? (
              <>
                <Title style={{ fontSize: 21 }}>{dialog === "cycleReset" ? "Justér HLR-cyklustimer" : "Justér adrenalin-timer"}</Title>
                <MinuteRuler
                  label="Tid på timeren"
                  value={selectedMinutes}
                  maxMinutes={dialog === "cycleReset" ? 3 : 10}
                  onChange={setSelectedMinutes}
                />
                <Text style={{ color: theme.colors.mutedText, fontSize: 13, lineHeight: 19 }}>
                  Ændrer kun timeren. Den samlede sessionstid og tidligere registreringer bevares.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Gem timerjustering"
                  onPress={dialog === "cycleReset" ? resetCycleTimer : resetAdrenalineTimer}
                  style={({ pressed }) => ({ minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: "#2679D3", opacity: pressed ? 0.7 : 1 })}
                >
                  <Text style={{ color: "#FFFFFF", fontWeight: "900" }}>Gem justering</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => setDialog(null)} style={({ pressed }) => ({ minHeight: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.65 : 1 })}>
                  <Text style={{ color: theme.colors.accentMuted, fontWeight: "800" }}>Annuller</Text>
                </Pressable>
              </>
            ) : dialog === "eventTime" ? (
              <>
                <Title style={{ fontSize: 21 }}>Justér hændelsestid</Title>
                <MinuteRuler
                  label="Tid fra sessionstart"
                  value={selectedMinutes}
                  maxMinutes={Math.max(0, Math.floor(elapsed / 60))}
                  relative
                  onChange={setSelectedMinutes}
                />
                <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: "800" }}>
                  Kl. {formatArrestClock(new Date(new Date(session.startedAt).getTime() + selectedMinutes * 60000).toISOString())}
                </Text>
                <Text style={{ color: theme.colors.mutedText, fontSize: 13, lineHeight: 19 }}>
                  Den oprindelige registrering bevares i historikken som rettet.
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Gem hændelsestid" onPress={saveEventTime} style={({ pressed }) => ({ minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: "#2679D3", opacity: pressed ? 0.7 : 1 })}>
                  <Text style={{ color: "#FFFFFF", fontWeight: "900" }}>Gem tid</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => setDialog(null)} style={({ pressed }) => ({ minHeight: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.65 : 1 })}>
                  <Text style={{ color: theme.colors.accentMuted, fontWeight: "800" }}>Annuller</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Title style={{ fontSize: 21 }}>{dialog === "end" ? "Afslut session?" : `Registrér ${dialog === "rosc" ? "ROSC" : "MORS"} og afslut?`}</Title>
                <Text style={{ color: theme.colors.text, lineHeight: 21 }}>
                  {dialog === "end" ? "Oversigten vises midlertidigt i hukommelsen i op til 15 minutter. Den slettes ved lukning eller genindlæsning." : `${dialog === "rosc" ? "ROSC" : "MORS"} registreres som udfald, og den aktive session afsluttes.`}
                </Text>
                <Pressable disabled={ending} onPress={() => finishSession(dialog === "rosc" || dialog === "mors" ? dialog : undefined)} style={({ pressed }) => ({ minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 14, borderWidth: 1, borderColor: "#D9434D", backgroundColor: "#D9434D", opacity: pressed || ending ? 0.6 : 1 })}><Text style={{ color: "#FFFFFF", fontWeight: "900" }}>{ending ? "Afslutter…" : dialog === "end" ? "Afslut session" : `Registrér ${dialog === "rosc" ? "ROSC" : "MORS"}`}</Text></Pressable>
                <Pressable disabled={ending} onPress={() => setDialog(null)} style={({ pressed }) => ({ minHeight: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.65 : 1 })}><Text style={{ color: theme.colors.accentMuted, fontWeight: "800" }}>Annuller</Text></Pressable>
              </>
            )}
          </ActionOverlay>
        ) : null}
      </Screen>
    </Background>
  );
}
