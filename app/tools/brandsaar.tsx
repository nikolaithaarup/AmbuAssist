import { useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Text, View, useWindowDimensions, type ViewStyle,
} from "react-native";
import { calculateBurnFluids, getBurnZones, isBurnFluidRelevant } from "../../src/domain/burns/calculations";
import type { BurnAgeGroup, BurnZone } from "../../src/domain/burns/constants";
import { estimateFractionalTbsa, parseBurnNumber, type ZoneFractions } from "../../src/domain/burns/selection";
import { useSettings } from "../../src/state/settings";
import { Background } from "../../src/ui/Background";
import { ClinicalDisclosure } from "../../src/ui/ClinicalDisclosure";
import { Input, Screen, Subtle, Title } from "../../src/ui/Ui";
import { theme } from "../../src/ui/theme";
import { ToolActionButton, ToolPageHeader, ToolSectionLabel } from "../../src/ui/ToolSurface";
import { hapticFavourite } from "../../src/ui/haptics";
import { openPhoneNumber } from "../../src/services/phoneAction";
import { AgeWeightRuler } from "../../src/features/weight-joule-dose/components/AgeWeightRuler";

const RH_BURNS_PHONE = "+4535451245";
const BURNS_SOURCE_URL = "https://drive.google.com/file/d/1d15X3jYTSIpkYOSs-muhuLSJ4WmtrH2I/view?usp=sharing";
type Lang = "da" | "en";
type Panel = "fluid" | "criteria" | "care" | "reset" | "age" | null;
const fmt = (n: number, lang: Lang) => n.toLocaleString(lang === "da" ? "da-DK" : "en-GB", { maximumFractionDigits: 2 });
const criteria = [
  ["Dyb skade >5%", "Deep burn >5%"],
  ["Ansigt, hænder, fødder eller store led", "Face, hands, feet or major joints"],
  ["Cirkulære dybe skader", "Circumferential deep burns"],
  ["Inhalationsskade", "Inhalation injury"],
  ["Ætsning eller elektricitet", "Chemical or electrical burns"],
  ["Større traume, mishandling eller væsentlig komorbiditet", "Major trauma, abuse or significant comorbidity"],
] as const;
const care = [
  ["Skyl med køligt vand ca. 15°C i max 20–30 min.", "Cool with water around 15°C for max 20–30 min."],
  ["Undgå hypotermi — hold resten af patienten varm.", "Avoid hypothermia — keep the rest of the patient warm."],
  ["Anlæg PVK x2 ved større brandskader.", "Establish two IV lines for major burns."],
  ["Giv sufficient smertestillende efter lokal instruks.", "Provide adequate analgesia per local protocol."],
  ["Pak patienten ind og hold varm under transport.", "Cover the patient and keep warm during transport."],
  ["Konferér med RH brandsårslæge ved relevante kriterier.", "Consult RH burn doctor when relevant criteria apply."],
  ["Ved inhalationsmistanke: høj ilt, tidlig ABCDE og overvej hurtig transport.", "If inhalation injury is suspected: high oxygen, early ABCDE and consider rapid transport."],
] as const;

function Choice({ label, selected, onPress, testID }: { label: string; selected?: boolean; onPress: () => void; testID?: string }) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ selected: !!selected }} onPress={onPress}
    style={({ pressed }) => [styles.choice, selected && styles.active, pressed && styles.pressed]}>
    <Text style={[styles.choiceText, selected && styles.activeText]}>{label}</Text>
  </Pressable>;
}

function ActionRow({ title, detail, onPress, warning = false, testID }: { title: string; detail?: string; onPress: () => void; warning?: boolean; testID?: string }) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={detail ? title + ", " + detail : title} onPress={onPress}
    style={({ pressed }) => [styles.actionRow, warning && { borderColor: theme.colors.warn }, pressed && styles.pressed]}>
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Text style={[styles.actionTitle, warning && { color: theme.colors.warn }]}>{title}</Text>
      {!!detail && <Subtle style={{ fontSize: 12, lineHeight: 16 }}>{detail}</Subtle>}
    </View>
    <Text style={{ color: theme.colors.accentMuted, fontSize: 23 }}>›</Text>
  </Pressable>;
}

function Sheet({ title, close, children, lang }: { title: string; close: () => void; children: ReactNode; lang: Lang }) {
  return <Modal transparent animationType="fade" visible onRequestClose={close}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
      <Pressable accessibilityRole="button" accessibilityLabel={lang === "da" ? "Luk" : "Close"} onPress={close} style={StyleSheet.absoluteFill} />
      <View accessibilityViewIsModal style={styles.sheet}>
        <View style={styles.handle}/>
        <View style={styles.sheetHeader}>
          <Title style={{ flex: 1, fontSize: 21, lineHeight: 27 }}>{title}</Title>
          <Pressable accessibilityRole="button" accessibilityLabel={lang === "da" ? "Luk" : "Close"} onPress={close} style={styles.close}><Text style={styles.actionTitle}>×</Text></Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
          {children}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

function BodyMap({ zones, fractions, lang, child, rear, onZone }: { zones: BurnZone[]; fractions: ZoneFractions; lang: Lang; child: boolean; rear: boolean; onZone: (id: string) => void }) {
  const part = (id: string, short: string, shape: ViewStyle) => {
    const zone = zones.find(z => z.id === id);
    if (!zone) return null;
    const fraction = fractions[id] ?? 0;
    const selected = fraction > 0;
    const label = lang === "da" ? zone.labelDa : zone.labelEn;
    return <Pressable key={id} testID={"burn-map-" + id} accessibilityRole="button" accessibilityState={{ selected }}
      accessibilityLabel={label + ", " + (selected ? fmt(zone.percent * fraction, lang) + "% TBSA, " + (fraction === 1 ? (lang === "da" ? "hele zonen" : "whole region") : (lang === "da" ? "del af zonen: " : "fraction of region: ") + Math.round(fraction * 100) + "%") : zone.percent + "% TBSA")}
      onPress={() => onZone(id)} style={({ pressed }) => [styles.part, shape, selected && styles.partSelected, pressed && styles.pressed]}>
      <Text numberOfLines={1} style={[styles.partLabel, selected && styles.partTextSelected]}>{short}</Text>
      <Text style={[styles.partValue, selected && styles.partTextSelected]}>{fmt(selected ? fraction * zone.percent : zone.percent, lang)}%</Text>
      {selected && <Text style={[styles.partCheck, styles.partTextSelected]}>{fraction === 1 ? (lang === "da" ? "Hele" : "Whole") : fraction === 0.25 ? "¼" : fraction === 0.5 ? "½" : "¾"}</Text>}
    </Pressable>;
  };
  const l = lang === "da" ? "V" : "L", r = lang === "da" ? "H" : "R";
  const first = rear ? "left" : "right", second = rear ? "right" : "left";
  const firstLabel = rear ? l : r, secondLabel = rear ? r : l;
  return <View style={{ alignItems: "center", gap: 4 }}>
    {part("head", lang === "da" ? "Hoved" : "Head", { width: child ? 90 : 74, height: child ? 66 : 56, borderRadius: 28 })}
    <View style={{ flexDirection: "row", alignItems: "stretch", gap: 5, width: "100%", maxWidth: 276 }}>
      {part(first + "Arm", firstLabel + (lang === "da" ? " arm" : " arm"), { flex: 1, minWidth: 58, height: 96, borderRadius: 23 })}
      {part(rear ? "backTorso" : "frontTorso", rear ? (lang === "da" ? "Ryg" : "Back") : (lang === "da" ? "Bryst/mave" : "Trunk"), { flex: 1.65, minWidth: 88, height: 96, borderRadius: 20 })}
      {part(second + "Arm", secondLabel + " arm", { flex: 1, minWidth: 58, height: 96, borderRadius: 23 })}
    </View>
    <View style={{ flexDirection: "row", gap: 5, width: "64%", maxWidth: 172 }}>
      {part(first + "Leg", firstLabel + (lang === "da" ? " ben" : " leg"), { flex: 1, height: child ? 77 : 96, borderRadius: 22 })}
      {part(second + "Leg", secondLabel + (lang === "da" ? " ben" : " leg"), { flex: 1, height: child ? 77 : 96, borderRadius: 22 })}
    </View>
    {!child && <View style={{ width: "100%", maxWidth: 172 }}>{part("perineum", "Perineum", { minHeight: 48, borderRadius: 13, flexDirection: "row", gap: 5 })}</View>}
  </View>;
}

export default function BurnsPage() {
  const { settings } = useSettings();
  const lang: Lang = settings.language === "da" ? "da" : "en";
  const da = lang === "da";
  const { width } = useWindowDimensions();
  const [ageGroup, setAgeGroup] = useState<BurnAgeGroup>("adult");
  const [nextAge, setNextAge] = useState<BurnAgeGroup>("adult");
  const [fractions, setFractions] = useState<ZoneFractions>({});
  const [manualPercent, setManualPercent] = useState("");
  const [weight, setWeight] = useState("");
  const [mode, setMode] = useState<"map" | "list" | "manual">("map");
  const [rear, setRear] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [marked, setMarked] = useState<number[]>([]);
  const zones = getBurnZones(ageGroup);
  const selectedZone = zones.find(z => z.id === zoneId);
  const mappedTbsa = estimateFractionalTbsa(ageGroup, fractions);
  const tbsa = mode === "manual" ? parseBurnNumber(manualPercent, 100, true) : mappedTbsa;
  const patientWeight = parseBurnNumber(weight, 500);
  const isFluidRelevant = tbsa !== null && isBurnFluidRelevant(ageGroup, tbsa);
  const consultTbsa = tbsa !== null && tbsa > (ageGroup === "adult" ? 10 : 5);
  const consult = consultTbsa || marked.length > 0;
  const fluids = calculateBurnFluids(patientWeight ?? 0, tbsa ?? 0);
  const call = () => { void openPhoneNumber(RH_BURNS_PHONE).catch(() => false); };
  const reset = () => { setFractions({}); setManualPercent(""); setWeight(""); setMarked([]); setMode("map"); setRear(false); setZoneId(null); setPanel(null); };
  const changeAge = (age: BurnAgeGroup) => {
    if (age === ageGroup) return;
    if (mappedTbsa > 0 || manualPercent.trim() || weight.trim() || marked.length) { setNextAge(age); setPanel("age"); return; }
    setAgeGroup(age); reset();
  };
  const selectFraction = (fraction: number) => {
    if (!selectedZone) return;
    setFractions(current => ({ ...current, [selectedZone.id]: fraction }));
    setZoneId(null); hapticFavourite();
  };
  const totalLabel = tbsa === null ? "—" : fmt(tbsa, lang) + "%";
  const disclaimerText =
    lang === "da"
      ? "Dette værktøj er kun beslutningsstøtte og erstatter ikke klinisk vurdering, lokale instrukser eller lægelig konference. TBSA og væske er estimater og skal tilpasses patientens tilstand."
      : "This tool is decision support only and does not replace clinical assessment, local protocols or medical consultation. TBSA and fluid calculations are estimates and must be adjusted to the patient.";

  const sourcesSubText =
    lang === "da"
      ? "Kildegrundlag for brandsårsbehandling, RH-kontakt, TBSA-vurdering og modificeret Parkland-estimat."
      : "Source basis for burn treatment, RH contact, TBSA assessment and modified Parkland estimate.";

  const renderedSources = [
    {
      id: "burns-rh-pocket-card",
      title:
        lang === "da"
          ? "Rigshospitalet / Brandsår.dk — Guidelines til behandling af brandsår"
          : "Rigshospitalet / Brandsår.dk — Guidelines for burn treatment",
      subtitle:
        lang === "da"
          ? "RH lommekort med præhospital behandling, skylning, PVK x2, smertebehandling, transport, TBSA-grænser og modificeret Parkland-vejledning."
          : "RH pocket card covering prehospital treatment, cooling, IV access, pain relief, transport, TBSA thresholds and modified Parkland guidance.",
      url: BURNS_SOURCE_URL,
    },
    {
      id: "burns-clinical-verification",
      title:
        lang === "da"
          ? "Klinisk verifikation kræves"
          : "Clinical verification required",
      subtitle:
        lang === "da"
          ? "Resultater i dette værktøj er vejledende og skal altid verificeres mod gældende lokale instrukser, lægelig konference og klinisk vurdering."
          : "Results in this tool are advisory and must always be verified against current local protocols, medical consultation and clinical judgement.",
    },
  ];


  return <Background><Screen style={{ gap: 6 }}>
    <View style={{ gap: 5 }}>
      <ToolPageHeader title={da ? "Brandsår" : "Burns"} actionLabel={da ? "Ring RH brandsårslæge" : "Call RH burns doctor"} actionDisplayLabel={da ? "☎ RH" : "☎ RH"} onAction={call}/>
      <View style={styles.segment}>
        <Choice testID="burn-adult" label={da ? "Voksen >15 år" : "Adult >15 yr"} selected={ageGroup === "adult"} onPress={() => changeAge("adult")}/>
        <Choice testID="burn-child" label={da ? "Barn ≤15 år" : "Child ≤15 yr"} selected={ageGroup === "child"} onPress={() => changeAge("child")}/>
      </View>
      <View style={styles.result}>
        <View style={{ flex: 1 }}>
          <ToolSectionLabel>{da ? "Samlet TBSA" : "Total TBSA"}</ToolSectionLabel>
          <Text testID="burn-total" accessibilityLiveRegion="polite" style={styles.total}>{totalLabel}</Text>
          <Subtle style={{ fontSize: 12, lineHeight: 16 }}>{da ? "2. og 3. grads brandsår · estimat" : "Partial/full thickness burns · estimate"}</Subtle>
        </View>
        <Pressable testID="burn-reset" accessibilityRole="button" onPress={() => setPanel("reset")} style={styles.close}><Text style={styles.choiceText}>{da ? "Nulstil" : "Reset"}</Text></Pressable>
      </View>
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 7, paddingBottom: 12 }} showsVerticalScrollIndicator>
      <View style={styles.segment}>
        <Choice label={da ? "Kropskort" : "Body map"} selected={mode === "map"} onPress={() => setMode("map")}/>
        <Choice label={da ? "Liste" : "List"} selected={mode === "list"} onPress={() => setMode("list")}/>
        <Choice label={da ? "Manuel" : "Manual"} selected={mode === "manual"} onPress={() => setMode("manual")}/>
      </View>
      {mode === "manual" ? <View style={styles.surface}>
        <ToolSectionLabel>{da ? "Manuel TBSA (%)" : "Manual TBSA (%)"}</ToolSectionLabel>
        <Input testID="burn-manual" accessibilityLabel={da ? "Manuel TBSA i procent" : "Manual TBSA in percent"} value={manualPercent} onChangeText={setManualPercent} keyboardType="decimal-pad" placeholder="0–100 %"/>
        {manualPercent.trim() && tbsa === null ? <Text style={styles.warning}>{da ? "Indtast et tal mellem 0 og 100." : "Enter a number between 0 and 100."}</Text> : null}
        <Subtle>{da ? "Patientens hånd inkl. fingre svarer cirka til 1%. Manuel værdi erstatter kropskortet." : "The patient's hand including fingers is approximately 1%. Manual value replaces the body map."}</Subtle>
      </View> : mode === "map" ? <View style={styles.surface}>
        <View style={styles.segment}>
          <Choice label={da ? "Forside" : "Front"} selected={!rear} onPress={() => setRear(false)}/>
          <Choice label={da ? "Bagside" : "Back"} selected={rear} onPress={() => setRear(true)}/>
        </View>
        <BodyMap zones={zones} fractions={fractions} lang={lang} child={ageGroup === "child"} rear={rear} onZone={setZoneId}/>
        <Subtle style={{ textAlign: "center", fontSize: 12, lineHeight: 16 }}>{da ? "Gul = medregnet TBSA. ¼, ½, ¾ eller hele zonen. H/V er patientens side. Hoved og lemmer deles mellem begge visninger." : "Yellow = included TBSA. ¼, ½, ¾ or whole region. R/L is the patient's side. Head and limbs are shared between views."}</Subtle>
      </View> : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {zones.map(z => <Pressable key={z.id} testID={"burn-list-" + z.id} accessibilityRole="button" accessibilityState={{ selected: (fractions[z.id] ?? 0) > 0 }} onPress={() => setZoneId(z.id)} style={({ pressed }) => [styles.listPart, (fractions[z.id] ?? 0) > 0 && styles.active, pressed && styles.pressed]}>
          <Text style={styles.actionTitle}>{da ? z.labelDa : z.labelEn}</Text><Subtle>{fmt(z.percent * (fractions[z.id] ?? 0), lang)} / {z.percent}%</Subtle>
        </Pressable>)}
      </View>}
      {mode !== "manual" && mappedTbsa > 0 && <Subtle style={{ fontSize: 12, lineHeight: 17 }}>{zones.filter(z => (fractions[z.id] ?? 0) > 0).map(z => (da ? z.labelDa : z.labelEn) + " " + fmt(z.percent * fractions[z.id]!, lang) + "%").join(" · ")}</Subtle>}
      <View style={{ flexDirection: width >= 720 ? "row" : "column", gap: 6 }}>
        <ActionRow testID="burn-criteria" title={consult ? (da ? "Konferér med RH" : "Consult RH") : (da ? "RH-konferencekriterier" : "RH consultation criteria")} detail={consultTbsa ? (da ? "TBSA-kriterium opfyldt" : "TBSA criterion met") : marked.length ? (da ? "Supplerende kriterium markeret" : "Additional criterion marked") : (da ? "Vurder også øvrige kriterier" : "Review other criteria as well")} warning={consult} onPress={() => setPanel("criteria")}/>
        <ActionRow testID="burn-fluids" title={da ? "Væskeestimat" : "Fluid estimate"} detail={tbsa !== null && tbsa > 0 && patientWeight !== null ? `${fmt(patientWeight,lang)} kg · ${fmt(Math.round(fluids.modifiedParklandTotal),lang)} ml / 24 ${da?"t":"h"}` : isFluidRelevant ? (da ? "Standard væskegrænse nået" : "Usual fluid threshold met") : (da ? "Modificeret Parkland" : "Modified Parkland")} onPress={() => setPanel("fluid")}/>
      </View>
      <ActionRow title={da ? "Præhospital huskeliste" : "Prehospital checklist"} onPress={() => setPanel("care")}/>
    </ScrollView>
    {selectedZone && <Sheet title={da ? selectedZone.labelDa : selectedZone.labelEn} close={() => setZoneId(null)} lang={lang}>
      <Subtle>{da ? "Hvor stor en del af hele zonen er forbrændt? Groft estimat." : "How much of the whole zone is burned? Rough estimate."} {selectedZone.percent}% TBSA.</Subtle>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[0.25, 0.5, 0.75, 1].map((f,i) => <Pressable key={f} testID={"burn-fraction-" + f} accessibilityRole="button" accessibilityState={{ selected: fractions[selectedZone.id] === f }} onPress={() => selectFraction(f)} style={({ pressed }) => [styles.fraction, fractions[selectedZone.id] === f && styles.partSelected, pressed && styles.pressed]}>
          <Text style={[styles.actionTitle, fractions[selectedZone.id] === f && styles.partTextSelected]}>{["¼", "½", "¾", da ? "Hele" : "Whole"][i]}</Text>
          <Text style={[styles.choiceText, fractions[selectedZone.id] === f && styles.partTextSelected]}>{fmt(f * selectedZone.percent, lang)}%</Text>
        </Pressable>)}
      </View>
      <ToolActionButton label={da ? "Fjern område (0%)" : "Remove region (0%)"} tone="secondary" onPress={() => selectFraction(0)}/>
    </Sheet>}
    {panel === "criteria" && <Sheet title={da ? "RH-konferencekriterier" : "RH consultation criteria"} close={() => setPanel(null)} lang={lang}>
      <Subtle>{da ? "TBSA: >10% voksne, >5% børn." : "TBSA: >10% adults, >5% children."} {consultTbsa ? (da ? "Kriterium opfyldt." : "Criterion met.") : ""}</Subtle>
      {criteria.map((c,i) => <Pressable key={i} accessibilityRole="checkbox" accessibilityState={{ checked: marked.includes(i) }} onPress={() => setMarked(old => old.includes(i) ? old.filter(x => x !== i) : [...old,i])} style={({ pressed }) => [styles.actionRow, marked.includes(i) && styles.active, pressed && styles.pressed]}>
        <Text style={{ color: theme.colors.warn, fontSize: 20 }}>{marked.includes(i) ? "☑" : "☐"}</Text><Text style={[styles.choiceText,{flex:1,textAlign:"left"}]}>{c[da ? 0 : 1]}</Text>
      </Pressable>)}
      {consult ? <Text style={styles.warning}>{da ? "Konferér med RH" : "Consult RH"}</Text> : <Subtle>{da ? "Ingen markerede kriterier udelukker ikke behov for konference." : "No marked criteria does not rule out a need for consultation."}</Subtle>}
      <ToolActionButton label={(da ? "Ring RH · " : "Call RH · ") + RH_BURNS_PHONE} tone="call" onPress={call}/>
    </Sheet>}
    {panel === "fluid" && <Sheet title={da ? "Væskeestimat" : "Fluid estimate"} close={() => setPanel(null)} lang={lang}>
      <ToolSectionLabel>{(da ? "TBSA · " : "TBSA · ") + totalLabel}</ToolSectionLabel>
      <Subtle>{(da ? "Standard væskegrænse: " : "Usual fluid threshold: ") + (ageGroup === "adult" ? "≥20%" : "≥10%")}</Subtle>
      <Input accessibilityLabel={da ? "Patientens vægt i kg" : "Patient weight in kg"} testID="burn-weight" keyboardType="decimal-pad" value={weight} onChangeText={setWeight} placeholder={da ? "Vægt i kg" : "Weight in kg"}/>
      <AgeWeightRuler language={lang} ageYears="" weightKg={weight} onAgeChange={() => {}} onWeightChange={setWeight} weightOnly/>
      {weight.trim() && patientWeight === null ? <Text style={styles.warning}>{da ? "Indtast en gyldig vægt (over 0, højst 500 kg)." : "Enter a valid weight (above 0, at most 500 kg)."}</Text> : null}
      {tbsa !== null && tbsa > 0 && patientWeight !== null ? <View style={styles.surface}>
        <Text style={isFluidRelevant ? styles.warning : styles.choiceText}>{isFluidRelevant ? (da ? "Væskeresuscitering bør overvejes" : "Consider fluid resuscitation") : (da ? "Under standard væskegrænse – ikke en væskeanbefaling" : "Below usual fluid threshold – not a fluid recommendation")}</Text>
        <ToolSectionLabel>{da ? "Modificeret Parkland · 24 timer" : "Modified Parkland · 24 hours"}</ToolSectionLabel>
        <Text testID="burn-fluid-total" style={styles.total}>{fmt(Math.round(fluids.modifiedParklandTotal), lang)} ml</Text>
        <Subtle>Ringer-laktat</Subtle>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[[da ? "Første 8 timer" : "First 8 hours", fluids.firstEightHours, fluids.firstHourRate], [da ? "Næste 16 timer" : "Next 16 hours", fluids.nextSixteenHours, fluids.laterHourRate]].map(([label,vol,rate]) => <View key={String(label)} style={[styles.surface,{flex:1,minWidth:0}]}>
            <Subtle>{label}</Subtle><Text style={styles.actionTitle}>{fmt(Math.round(Number(vol)),lang)} ml</Text><Text style={styles.choiceText}>{fmt(Math.round(Number(rate)),lang)} ml/{da?"t":"h"}</Text>
          </View>)}
        </View>
        <Subtle>{da ? "Regnet fra skadestidspunktet. Tilpas altid efter klinik, transporttid, lokal instruks og lægelig konference." : "From time of injury. Always adjust to clinical status, transport time, local protocol and medical consultation."}</Subtle>
      </View> : <Subtle>{da ? "Indtast gyldig TBSA og vægt for at beregne." : "Enter valid TBSA and weight to calculate."}</Subtle>}
    </Sheet>}
    {panel === "care" && <Sheet title={da ? "Præhospital huskeliste" : "Prehospital checklist"} close={() => setPanel(null)} lang={lang}>
      {care.map((item,i) => <Text key={i} style={{ color:theme.colors.text,lineHeight:22 }}>{i+1}. {item[da?0:1]}</Text>)}
      <ToolActionButton label={(da ? "Ring RH · " : "Call RH · ") + RH_BURNS_PHONE} tone="call" onPress={call}/>
          <ClinicalDisclosure
            disclaimer={disclaimerText}
            sourcesIntro={sourcesSubText}
            sources={renderedSources}
          />

    </Sheet>}
    {(panel === "reset" || panel === "age") && <Sheet title={panel === "age" ? (da ? "Skift patienttype?" : "Change patient type?") : (da ? "Nulstil beregning?" : "Reset calculation?")} close={() => setPanel(null)} lang={lang}>
      <Subtle>{da ? "TBSA, vægt og markerede kriterier ryddes." : "TBSA, weight and marked criteria will be cleared."}</Subtle>
      <ToolActionButton label={da ? "Bekræft" : "Confirm"} tone="danger" onPress={() => { if(panel === "age") setAgeGroup(nextAge); reset(); }}/>
      <ToolActionButton label={da ? "Annuller" : "Cancel"} tone="secondary" onPress={() => setPanel(null)}/>
    </Sheet>}
  </Screen></Background>;
}

const styles = StyleSheet.create({
  segment: { flexDirection: "row", gap: 5 },
  choice: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.colors.cardBorder, borderRadius: 12, paddingHorizontal: 5, paddingVertical: 5, backgroundColor: theme.colors.interactive },
  active: { backgroundColor: theme.colors.accentSurface, borderColor: theme.colors.accentMuted },
  choiceText: { color: theme.colors.text, fontSize: 13, fontWeight: "700", textAlign: "center" },
  activeText: { color: theme.colors.accentMuted, fontWeight: "900" },
  pressed: { opacity: 0.75 },
  result: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 4, paddingHorizontal: 10, borderLeftWidth: 3, borderColor: theme.colors.headingAccent },
  total: { color: theme.colors.headingAccent, fontSize: 34, fontWeight: "900", fontVariant: ["tabular-nums"], lineHeight: 40 },
  close: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: 1, borderColor: theme.colors.cardBorder, paddingHorizontal: 8 },
  surface: { padding: 8, gap: 7, borderWidth: 1, borderColor: theme.colors.cardBorder, borderRadius: 15, backgroundColor: theme.colors.card },
  part: { alignItems: "center", justifyContent: "center", minHeight: 44, backgroundColor: theme.colors.interactive, borderColor: theme.colors.accentMuted, borderWidth: 1, paddingHorizontal: 2, paddingVertical: 3 },
  partSelected: { backgroundColor: theme.colors.headingAccent, borderColor: theme.colors.headingAccent },
  partTextSelected: { color: theme.colors.onAccent },
  partLabel: { fontSize: 11, color: theme.colors.text, fontWeight: "800", textAlign: "center" },
  partValue: { fontSize: 17, color: theme.colors.text, fontWeight: "900", fontVariant: ["tabular-nums"] },
  partCheck: { fontSize: 11, fontWeight: "700", color: theme.colors.text, opacity: 0.85 },
  listPart: { flexGrow: 1, flexBasis: "45%", minHeight: 58, borderWidth: 1, borderRadius: 12, padding: 8, borderColor: theme.colors.cardBorder, backgroundColor: theme.colors.card },
  actionRow: { flexGrow: 1, minHeight: 48, flexDirection: "row", gap: 10, alignItems: "center", borderWidth: 1, borderRadius: 13, borderColor: theme.colors.cardBorder, paddingHorizontal: 11, paddingVertical: 6, backgroundColor: theme.colors.card },
  actionTitle: { color: theme.colors.text, fontWeight: "800", fontSize: 15 },
  warning: { color: theme.colors.warn, fontWeight: "800", fontSize: 15 },
  overlay: { flex: 1, backgroundColor: "rgba(5,7,5,0.72)", justifyContent: "flex-end", alignItems: "center" },
  sheet: { width: "100%", maxWidth: 560, maxHeight: "90%", borderTopLeftRadius: 23, borderTopRightRadius: 23, backgroundColor: theme.colors.backgroundBase, borderWidth: 1, borderColor: theme.colors.cardBorder, padding: 16, paddingBottom: 24, gap: 10 },
  sheetHeader: { flexDirection: "row", gap: 8, alignItems: "center" },
  handle: { width: 36, height: 4, borderRadius: 4, backgroundColor: theme.colors.mutedText, alignSelf: "center" },
  fraction: { flexBasis: "45%", flexGrow: 1, minHeight: 64, alignItems: "center", justifyContent: "center", gap: 3, borderRadius: 13, borderColor: theme.colors.cardBorder, borderWidth: 1, backgroundColor: theme.colors.interactive },
});
