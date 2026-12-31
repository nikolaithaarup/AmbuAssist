import { useDialogInsets } from "../../src/ui/useDialogInsets";
import { useState, type ReactNode } from "react";
import {
  Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Text, View, useWindowDimensions,
} from "react-native";
import { adultBurnEstimateMl, getBurnZones, isBurnFluidRelevant } from "../../src/domain/burns/calculations";
import type { BurnAgeGroup, BurnZone } from "../../src/domain/burns/constants";
import { estimateFractionalTbsa, getBurnZoneFraction, getBurnSurfaceFraction, isTwoSidedZone, setBurnSurfaceFraction, setWholeBurnZoneFraction, parseBurnNumber, type ZoneFractions } from "../../src/domain/burns/selection";
import { BODY_ART } from "../../src/features/burns/bodyArtwork";
import { useSettings } from "../../src/state/settings";
import { Background } from "../../src/ui/Background";
import { ClinicalDisclosure } from "../../src/ui/ClinicalDisclosure";
import { Input, Screen, Subtle, Title } from "../../src/ui/Ui";
import { theme } from "../../src/ui/theme";
import { ToolActionButton, ToolSectionLabel } from "../../src/ui/ToolSurface";
import { hapticFavourite } from "../../src/ui/haptics";
import { openPhoneNumber } from "../../src/services/phoneAction";
import { AgeWeightRuler } from "../../src/features/weight-joule-dose/components/AgeWeightRuler";

const RH_BURNS_PHONE = "+4535451245";
const BURNS_SOURCE_URL = "https://drive.google.com/file/d/1d15X3jYTSIpkYOSs-muhuLSJ4WmtrH2I/view?usp=sharing";
type Lang = "da" | "en";
type Panel = "contact" | "fluid" | "criteria" | "care" | "reset" | "age" | null;
const fmt = (n: number, lang: Lang) => n.toLocaleString(lang === "da" ? "da-DK" : "en-GB", { maximumFractionDigits: 3 });
const criteria = [
  ["Dyb skade >5%", "Deep burn >5%"],
  ["Ansigt, hænder, fødder eller store led", "Face, hands, feet or major joints"],
  ["Cirkulære dybe skader", "Circumferential deep burns"],
  ["Inhalationsskade", "Inhalation injury"],
  ["Ætsning eller elektricitet", "Chemical or electrical burns"],
  ["Større traume, mishandling eller væsentlig komorbiditet", "Major trauma, abuse or significant comorbidity"],
  ["Graviditet", "Pregnancy"],
  ["Ekstrem alder (ældre eller små børn)", "Extremes of age (older adults or young children)"],
] as const;
const care = [
  ["Skyl med køligt vand ca. 15 °C i 20–30 min. Maks. 20 min. ved risiko for hypotermi.", "Cool with water around 15 °C for 20–30 min. Limit to 20 min if at risk of hypothermia."],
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

type BurnMode = "map" | "list" | "manual";

function ModeIcon({ mode, selected, lang, onPress }: { mode: BurnMode; selected: boolean; lang: Lang; onPress: () => void }) {
  const color = selected ? theme.colors.accentMuted : theme.colors.text;
  const labels = lang === "da" ? { map: "Kropskort", list: "Liste", manual: "Manuel" } : { map: "Body map", list: "List", manual: "Manual" };
  return <Pressable testID={"burn-mode-" + mode} accessibilityRole="button" accessibilityLabel={labels[mode]} accessibilityState={{ selected }} onPress={onPress}
    style={({ pressed }) => [styles.modeButton, selected && styles.active, pressed && styles.pressed]}>
    <View pointerEvents="none" style={{ width: 23, height: 28, justifyContent: "center", alignItems: "center" }}>
      {mode === "map" ? <Image accessible={false} source={{ uri: BODY_ART.adult.uri }} resizeMode="contain" style={{ width: 20, height: 28, opacity: selected ? 1 : 0.75 }}/>
        : mode === "list" ? <View style={{ gap: 4 }}>
          {[0,1,2].map(n => <View key={n} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: color }}/>
            <View style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: color }}/>
          </View>)}
        </View> : <View style={{ width: 21, height: 24, borderRadius: 4, borderWidth: 1.5, borderColor: color, alignItems: "center", justifyContent: "center", gap: 2 }}>
          <View style={{ width: 13, height: 4, borderRadius: 1, backgroundColor: color }}/>
          {[0,1,2].map(n => <View key={n} style={{ flexDirection: "row", gap: 2 }}>
            {[0,1,2].map(k => <View key={k} style={{ width: 3, height: 3, borderRadius: 0.5, backgroundColor: color }}/>)}
          </View>)}
        </View>}
    </View>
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
  const dialogInsets = useDialogInsets(0);
  return <Modal transparent animationType="fade" visible onRequestClose={close}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.overlay, dialogInsets]}>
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

type MapRegion = { id: string; x: number; y: number; w: number; h: number; lx: number; ly: number };
// Coordinates correspond to the cropped artwork, in its original 144-pixel coordinate space.
// Left/right is the patient's side, not the viewer's. Each hit target is disjoint.
const ADULT_REGIONS: MapRegion[] = [
  { id: "head", x: 45, y: 0, w: 54, h: 56, lx: 72, ly: 29 },
  { id: "rightArm", x: 0, y: 56, w: 43, h: 143, lx: 20, ly: 153 },
  { id: "leftArm", x: 101, y: 56, w: 43, h: 143, lx: 124, ly: 153 },
  { id: "torso", x: 43, y: 56, w: 58, h: 124, lx: 72, ly: 127 },
  { id: "rightLeg", x: 0, y: 199, w: 72, h: 136, lx: 35, ly: 243 },
  { id: "leftLeg", x: 72, y: 199, w: 72, h: 136, lx: 109, ly: 243 },
  { id: "perineum", x: 43, y: 180, w: 58, h: 19, lx: 72, ly: 189 },
];
const CHILD_REGIONS: MapRegion[] = [
  { id: "head", x: 43, y: 0, w: 58, h: 72, lx: 72, ly: 37 },
  { id: "rightArm", x: 0, y: 72, w: 43, h: 99, lx: 20, ly: 146 },
  { id: "leftArm", x: 101, y: 72, w: 43, h: 99, lx: 124, ly: 146 },
  { id: "torso", x: 43, y: 72, w: 58, h: 99, lx: 72, ly: 123 },
  { id: "rightLeg", x: 0, y: 171, w: 72, h: 114, lx: 35, ly: 216 },
  { id: "leftLeg", x: 72, y: 171, w: 72, h: 114, lx: 109, ly: 216 },
];

function BodyMap({ zones, fractions, lang, child, availableHeight, onZone }: { zones: BurnZone[]; fractions: ZoneFractions; lang: Lang; child: boolean; availableHeight: number; onZone: (id: string) => void }) {
  const { width } = useWindowDimensions();
  const da = lang === "da";
  const art = child ? BODY_ART.child : BODY_ART.adult;
  // Fit the whole figure in the measured scroll viewport when practical; retain a usable minimum on short screens.
  const targetHeight = Math.max(310, Math.min(380, availableHeight > 0 ? availableHeight - 38 : 340));
  const scale = Math.min(targetHeight / art.height, Math.max(120, width - 100) / art.width);
  const regions = child ? CHILD_REGIONS : ADULT_REGIONS;
  return <View style={{ alignItems: "center", gap: 5 }}>
    <View testID={child ? "burn-art-child" : "burn-art-adult"} style={{ width: art.width * scale, height: art.height * scale, position: "relative" }}>
      <Image source={{ uri: art.uri }} resizeMode="contain" accessible={false} style={{ position: "absolute", left: 0, top: 0, width: art.width * scale, height: art.height * scale }}/>
      {regions.map(region => {
        const ids = region.id === "torso" ? ["frontTorso", "backTorso"] : [region.id];
        const parts = zones.filter(z => ids.includes(z.id));
        if (!parts.length) return null;
        const max = parts.reduce((sum,z) => sum + z.percent, 0);
        const amount = parts.reduce((sum,z) => sum + z.percent * getBurnZoneFraction(fractions,z.id), 0);
        const selected = amount > 0;
        const label = region.id === "torso" ? (da ? "Bryst/mave og ryg" : "Front and back of trunk") : da ? parts[0]!.labelDa : parts[0]!.labelEn;
        const side = region.id.startsWith("left") ? (da ? "V" : "L") : region.id.startsWith("right") ? (da ? "H" : "R") : "";
        const value = fmt(selected ? amount : max, lang) + "%";
        // Use the entire formatted value, including the side, decimal separator and percent sign.
        // Keep long limb labels apart by positioning them toward the outside of the figure.
        const displayValue = (side ? side + " " : "") + value;
        const boxW = Math.max(40, Math.min(64, displayValue.length * 7 + 8));
        // Keep a single 44px perineum target centred on the groin.
        const perineum = region.id === "perineum";
        const hitX = perineum ? region.lx * scale - 22 : region.x * scale;
        const hitY = perineum ? region.ly * scale - 22 : region.y * scale;
        const hitW = perineum ? 44 : region.w * scale;
        const hitH = perineum ? 44 : region.h * scale;
        return <Pressable key={region.id} testID={"burn-map-" + region.id}
          accessibilityRole="button" accessibilityState={{ selected }}
          accessibilityLabel={label + ", " + value + " TBSA" + (selected ? (da ? " medregnet" : " included") : (da ? " i alt" : " maximum"))}
          onPress={() => onZone(region.id)}
          style={({ pressed }) => ({ position: "absolute", left: hitX, top: hitY, width: hitW, height: hitH, zIndex: perineum ? 1 : 0, opacity: pressed ? 0.65 : 1 })}>
          <View pointerEvents="none" style={{ position: "absolute", left: region.lx * scale - hitX - boxW / 2, top: region.ly * scale - hitY - 10, width: boxW, minHeight: 20, borderRadius: 5, alignItems: "center", justifyContent: "center", backgroundColor: selected ? theme.colors.headingAccent : "#F6F6F3", borderWidth: selected ? 1 : 0, borderColor: "#353736" }}>
            <Text testID={"burn-label-" + region.id} style={{ color: "#292C29", fontSize: 11, lineHeight: 15, fontWeight: "900", fontVariant: ["tabular-nums"], textAlign: "center" }}>{displayValue}</Text>
          </View>
        </Pressable>;
      })}
    </View>
  </View>;
}

export default function BurnsPage() {
  const { settings } = useSettings();
  const lang: Lang = settings.language === "da" ? "da" : "en";
  const da = lang === "da";
  const { width } = useWindowDimensions();
  const [mapViewportHeight, setMapViewportHeight] = useState(0);
  const [ageGroup, setAgeGroup] = useState<BurnAgeGroup>("adult");
  const [nextAge, setNextAge] = useState<BurnAgeGroup>("adult");
  const [fractions, setFractions] = useState<ZoneFractions>({});
  const [manualPercent, setManualPercent] = useState("");
  const [weight, setWeight] = useState("");
  const [mode, setMode] = useState<BurnMode>("map");
  const [panel, setPanel] = useState<Panel>(null);
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [marked, setMarked] = useState<number[]>([]);
  const zones = getBurnZones(ageGroup);
  const selectedZone = zones.find(z => z.id === (zoneId === "torso" ? "frontTorso" : zoneId));
  const mappedTbsa = estimateFractionalTbsa(ageGroup, fractions);
  const tbsa = mode === "manual" ? parseBurnNumber(manualPercent, 100, true) : mappedTbsa;
  const patientWeight = parseBurnNumber(weight, 500);
  const consultTbsa = tbsa !== null && tbsa > (ageGroup === "adult" ? 10 : 5);
  const consult = consultTbsa || marked.length > 0;
  const estimateMl = adultBurnEstimateMl(ageGroup, patientWeight, tbsa);
  const call = () => setPanel("contact");
  const reset = () => { setFractions({}); setManualPercent(""); setWeight(""); setMarked([]); setMode("map"); setZoneId(null); setPanel(null); };
  const changeAge = (age: BurnAgeGroup) => {
    if (age === ageGroup) return;
    if (mappedTbsa > 0 || manualPercent.trim() || weight.trim() || marked.length) { setNextAge(age); setPanel("age"); return; }
    setAgeGroup(age); reset();
  };
  const selectFraction = (fraction: number) => {
    if (!selectedZone) return;
    setFractions(current => setWholeBurnZoneFraction(current, selectedZone.id, fraction));
    setZoneId(null); hapticFavourite();
  };
  const totalLabel = tbsa === null ? "—" : fmt(tbsa, lang) + "%";
  const disclaimerText =
    lang === "da"
      ? "Dette værktøj er kun beslutningsstøtte og erstatter ikke klinisk vurdering, lokale instrukser eller lægelig konference. TBSA og væske er estimater og skal tilpasses patientens tilstand."
      : "This tool is decision support only and does not replace clinical assessment, local protocols or medical consultation. TBSA and fluid calculations are estimates and must be adjusted to the patient.";

  const sourcesSubText =
    lang === "da"
      ? "RH-kontakt og brandsår. Lokal godkendelse af TBSA og væskeformel er ikke bekræftet."
      : "RH contact and burns. Local approval of the TBSA and fluid formula is unconfirmed.";

  const renderedSources = [
    {
      id: "burns-rh-pocket-card",
      title:
        lang === "da"
          ? "Rigshospitalet / Brandsår.dk — Guidelines til behandling af brandsår"
          : "Rigshospitalet / Brandsår.dk — Guidelines for burn treatment",
      subtitle:
        lang === "da"
          ? "RH-lommekort, side 2 mærket 2024. Transportvejledning og modificeret Parkland er adskilt. Kontrollér gældende lokal instruks."
          : "RH pocket card, page 2 marked 2024. Separate transport guidance and modified Parkland calculation. Verify the current local protocol.",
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


  return <Background><Screen style={{ gap: 4, paddingTop: 6, paddingBottom: 6 }}>
    <View testID="burn-compact-header" style={{ gap: 4 }}>
      <View style={styles.topRow}>
        <View style={styles.ageGroup}>
          {(["adult", "child"] as const).map(age => {
            const adult = age === "adult";
            const selected = ageGroup === age;
            const art = BODY_ART[age];
            const label = adult ? (da ? "Voksen" : "Adult") : (da ? "Barn" : "Child");
            const ageLabel = adult ? ">15" : "≤15";
            return <Pressable key={age} testID={"burn-" + age} accessibilityRole="button"
              accessibilityLabel={label + " " + ageLabel + (da ? " år" : " yr")} accessibilityState={{ selected }}
              onPress={() => changeAge(age)} style={({ pressed }) => [styles.ageChoice, selected && styles.active, pressed && styles.pressed]}>
              <Image accessible={false} source={{ uri: art.uri }} resizeMode="contain" style={{ width: 14, height: 29, opacity: selected ? 1 : 0.65 }}/>
              <View style={{ alignItems: "center" }}>
                <Text style={[styles.ageText, selected && styles.activeText]}>{label}</Text>
                <Text style={styles.ageHint}>{ageLabel}</Text>
              </View>
            </Pressable>;
          })}
        </View>
        <Pressable testID="burn-call-rh" accessibilityRole="button" accessibilityLabel={da ? "Ring RH brandsårslæge" : "Call RH burns doctor"} onPress={call} style={({ pressed }) => [styles.compactButton, pressed && styles.pressed]}>
          <Text style={[styles.choiceText,{color:theme.colors.accentMuted}]}>☎ RH</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", gap: 4, alignItems: "stretch" }}>
        <View style={{ flexDirection: "row", gap: 4 }}>
          {(["map","list","manual"] as const).map(item => <ModeIcon key={item} mode={item} lang={lang} selected={mode === item} onPress={() => setMode(item)}/>)}
        </View>
        <View style={styles.compactResult}>
          <Text style={styles.tbsaLabel}>TBSA</Text>
          <Text testID="burn-total" accessibilityLiveRegion="polite" style={[styles.total, { fontSize: width < 360 && totalLabel.length > 5 ? 21 : 25, lineHeight: 29 }]}>{totalLabel}</Text>
        </View>
        <Pressable testID="burn-reset" accessibilityRole="button" accessibilityLabel={da ? "Nulstil beregning" : "Reset calculation"} onPress={() => setPanel("reset")} style={({ pressed }) => [styles.compactButton, pressed && styles.pressed]}>
          <Text style={{ color: theme.colors.text, fontSize: 20, fontWeight: "800" }}>↺</Text>
        </Pressable>
      </View>
      <Subtle style={{ fontSize: 11, lineHeight: 15 }}>{da ? "2. og 3. grads brandsår · estimat" : "Partial/full thickness burns · estimate"}{ageGroup === "child" && mode !== "manual" ? (da ? " · Aldersafhængigt" : " · Age-dependent") : ""}</Subtle>
    </View>
    <ScrollView testID="burn-scroll" onLayout={event => setMapViewportHeight(event.nativeEvent.layout.height)} style={{ flex: 1, minHeight: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 5, paddingBottom: 8 }} showsVerticalScrollIndicator>
      {mode === "manual" ? <View style={styles.surface}>
        <ToolSectionLabel>{da ? "Manuel TBSA (%)" : "Manual TBSA (%)"}</ToolSectionLabel>
        <Input testID="burn-manual" accessibilityLabel={da ? "Manuel TBSA i procent" : "Manual TBSA in percent"} value={manualPercent} onChangeText={setManualPercent} keyboardType="decimal-pad" placeholder="0–100 %"/>
        {manualPercent.trim() && tbsa === null ? <Text style={styles.warning}>{da ? "Angiv 0–100 med højst tre decimaler." : "Enter 0–100 with up to three decimals."}</Text> : null}
        <Subtle>{da ? "Patientens hånd inkl. fingre svarer cirka til 1%. Manuel værdi erstatter kropskortet." : "The patient's hand including fingers is approximately 1%. Manual value replaces the body map."}</Subtle>
      </View> : mode === "map" ? <View style={[styles.surface,{paddingVertical:4,gap:3}]}>
        <BodyMap zones={zones} fractions={fractions} lang={lang} child={ageGroup === "child"} availableHeight={mapViewportHeight} onZone={setZoneId}/>
        <Subtle style={{ textAlign: "center", fontSize: 12, lineHeight: 16 }}>{da ? "Tryk på område · Gul = medregnet · H/V = patientens side." : "Tap a region · Yellow = included · R/L = patient’s side."}</Subtle>
      </View> : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {zones.map(z => <Pressable key={z.id} testID={"burn-list-" + z.id} accessibilityRole="button" accessibilityState={{ selected: getBurnZoneFraction(fractions,z.id) > 0 }} onPress={() => setZoneId(z.id)} style={({ pressed }) => [styles.listPart, getBurnZoneFraction(fractions,z.id) > 0 && styles.active, pressed && styles.pressed]}>
          <Text style={styles.actionTitle}>{da ? z.labelDa : z.labelEn}</Text><Subtle>{fmt(z.percent * getBurnZoneFraction(fractions,z.id), lang)} / {z.percent}%</Subtle>
        </Pressable>)}
      </View>}
      {ageGroup === "child" && mode !== "manual" && <Subtle style={{ fontSize: 12, lineHeight: 16 }}>{da ? "Forenklet børnemodel. Kropsproportioner varierer med alder; verificér TBSA med aldersjusteret Lund-Browder eller lokal instruks." : "Simplified child model. Body proportions vary with age; verify TBSA using age-adjusted Lund-Browder or local guidance."}</Subtle>}
      {mode !== "manual" && mappedTbsa > 0 && <Subtle style={{ fontSize: 12, lineHeight: 17 }}>{zones.filter(z => getBurnZoneFraction(fractions,z.id) > 0).map(z => (da ? z.labelDa : z.labelEn) + " " + fmt(z.percent * getBurnZoneFraction(fractions,z.id), lang) + "%").join(" · ")}</Subtle>}
      <View style={{ flexDirection: width >= 720 ? "row" : "column", gap: 6 }}>
        <ActionRow testID="burn-criteria" title={consult ? (da ? "Konferér med RH" : "Consult RH") : (da ? "RH-konferencekriterier" : "RH consultation criteria")} detail={consultTbsa ? (da ? "TBSA-kriterium opfyldt" : "TBSA criterion met") : marked.length ? (da ? "Supplerende kriterium markeret" : "Additional criterion marked") : (da ? "Vurder også øvrige kriterier" : "Review other criteria as well")} warning={consult} onPress={() => setPanel("criteria")}/>
        <ActionRow testID="burn-fluids" title={da ? "Væskeestimat" : "Fluid estimate"} detail={da ? "Nominelt overslag · ingen ordination" : "Nominal estimate only · no prescription"} onPress={() => setPanel("fluid")}/>
      </View>
      <ActionRow title={da ? "Præhospital huskeliste" : "Prehospital checklist"} onPress={() => setPanel("care")}/>
    </ScrollView>
    {selectedZone && <Sheet title={zoneId === "torso" ? (da ? "Bryst/mave og ryg" : "Trunk") : da ? selectedZone.labelDa : selectedZone.labelEn} close={() => setZoneId(null)} lang={lang}>
      {zoneId === "torso" || isTwoSidedZone(selectedZone.id) ? <>
        <Subtle>{da ? "Vælg hvor meget af hver side der er forbrændt. Ændringer medregnes med det samme." : "Choose how much of each side is burned. Changes are included immediately."}</Subtle>
        {(["front", "back"] as const).map(side => {
          const torso = zoneId === "torso";
          const id = torso ? (side === "front" ? "frontTorso" : "backTorso") : selectedZone.id;
          const max = torso ? zones.find(z => z.id === id)!.percent : selectedZone.percent / 2;
          const current = torso ? getBurnZoneFraction(fractions,id) : getBurnSurfaceFraction(fractions,id,side);
          return <View key={side} style={{ gap: 5 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={styles.actionTitle}>{side === "front" ? (da ? "Forside" : "Front") : (da ? "Bagside" : "Back")}</Text>
              <Subtle>{fmt(current * max,lang)} / {fmt(max,lang)}% TBSA</Subtle>
            </View>
            <View style={styles.segment}>
              {[0,0.25,0.5,0.75,1].map((fraction,index) => <Choice key={fraction} testID={"burn-" + side + "-" + fraction} label={["0","¼","½","¾",da ? "Hele" : "All"][index]!} selected={current === fraction} onPress={() => {
                setFractions(old => torso ? setWholeBurnZoneFraction(old,id,fraction) : setBurnSurfaceFraction(old,id,side,fraction)); hapticFavourite();
              }}/>)}
            </View>
          </View>;
        })}
        <ToolActionButton label={da ? "Hele området (begge sider)" : "Whole region (both sides)"} tone="secondary" onPress={() => {
          setFractions(old => zoneId === "torso" ? setWholeBurnZoneFraction(setWholeBurnZoneFraction(old,"frontTorso",1),"backTorso",1) : setWholeBurnZoneFraction(old,selectedZone.id,1)); hapticFavourite();
        }}/>
        <ToolActionButton label={da ? "Fjern område (0%)" : "Remove region (0%)"} tone="secondary" onPress={() => {
          setFractions(old => zoneId === "torso" ? setWholeBurnZoneFraction(setWholeBurnZoneFraction(old,"frontTorso",0),"backTorso",0) : setWholeBurnZoneFraction(old,selectedZone.id,0)); hapticFavourite();
        }}/>
        <Pressable testID="burn-region-done" accessibilityRole="button" onPress={() => setZoneId(null)} style={[styles.choice, styles.partSelected]}><Text style={[styles.choiceText,styles.partTextSelected]}>{da ? "Færdig" : "Done"}</Text></Pressable>
      </> : <>
        <Subtle>{da ? "Hvor stor en del af hele zonen er forbrændt? Groft estimat." : "How much of the whole zone is burned? Rough estimate."} {selectedZone.percent}% TBSA.</Subtle>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {[0.25, 0.5, 0.75, 1].map((f,i) => <Pressable key={f} testID={"burn-fraction-" + f} accessibilityRole="button" accessibilityState={{ selected: getBurnZoneFraction(fractions,selectedZone.id) === f }} onPress={() => selectFraction(f)} style={({ pressed }) => [styles.fraction, getBurnZoneFraction(fractions,selectedZone.id) === f && styles.partSelected, pressed && styles.pressed]}>
            <Text style={[styles.actionTitle, getBurnZoneFraction(fractions,selectedZone.id) === f && styles.partTextSelected]}>{["¼", "½", "¾", da ? "Hele" : "Whole"][i]}</Text>
            <Text style={[styles.choiceText, getBurnZoneFraction(fractions,selectedZone.id) === f && styles.partTextSelected]}>{fmt(f * selectedZone.percent, lang)}%</Text>
          </Pressable>)}
        </View>
        <ToolActionButton label={da ? "Fjern område (0%)" : "Remove region (0%)"} tone="secondary" onPress={() => selectFraction(0)}/>
      </>}
    </Sheet>}
    {panel === "criteria" && <Sheet title={da ? "RH-konferencekriterier" : "RH consultation criteria"} close={() => setPanel(null)} lang={lang}>
      <Subtle>{da ? "TBSA: >10% voksne, >5% børn." : "TBSA: >10% adults, >5% children."} {consultTbsa ? (da ? "Kriterium opfyldt." : "Criterion met.") : ""}</Subtle>
      {criteria.map((c,i) => <Pressable key={i} accessibilityRole="checkbox" accessibilityState={{ checked: marked.includes(i) }} onPress={() => setMarked(old => old.includes(i) ? old.filter(x => x !== i) : [...old,i])} style={({ pressed }) => [styles.actionRow, marked.includes(i) && styles.active, pressed && styles.pressed]}>
        <Text style={{ color: theme.colors.warn, fontSize: 20 }}>{marked.includes(i) ? "☑" : "☐"}</Text><Text style={[styles.choiceText,{flex:1,textAlign:"left"}]}>{c[da ? 0 : 1]}</Text>
      </Pressable>)}
      {consult ? <Text style={styles.warning}>{da ? "Konferér med RH" : "Consult RH"}</Text> : <Subtle>{da ? "Ingen markerede kriterier udelukker ikke behov for konference." : "No marked criteria does not rule out a need for consultation."}</Subtle>}
      <ToolActionButton label={(da ? "Ring RH · " : "Call RH · ") + RH_BURNS_PHONE} tone="call" onPress={call}/>
    </Sheet>}
    {panel === "contact" && <Sheet title={da?"RH · brandsårslæge":"RH · burns doctor"} close={()=>setPanel(null)} lang={lang}>
      <Subtle>{da?"RH-lommekort uden bekræftet gyldighedsdato. Kontrollér nummeret i aktuel instruks.":"RH pocket card without a confirmed effective date. Check the current instruction."}</Subtle>
      <Text selectable style={styles.actionTitle}>{RH_BURNS_PHONE}</Text>
      <ToolActionButton label={da?"Nummer kontrolleret · ring":"Number checked · call"} onPress={()=>void openPhoneNumber(RH_BURNS_PHONE).catch(()=>false)}/>
    </Sheet>}
    {panel === "fluid" && <Sheet title={da ? "Væskeestimat" : "Fluid estimate"} close={() => setPanel(null)} lang={lang}>
      <ToolSectionLabel>{(da ? "TBSA · " : "TBSA · ") + totalLabel}</ToolSectionLabel>
      <Input accessibilityLabel={da ? "Patientens vægt i kg" : "Patient weight in kg"} testID="burn-weight" keyboardType="decimal-pad" value={weight} onChangeText={setWeight} placeholder={da ? "Vægt i kg" : "Weight in kg"}/>
      <AgeWeightRuler language={lang} ageYears="" weightKg={weight} onAgeChange={() => {}} onWeightChange={setWeight} weightOnly/>
      {weight.trim() && patientWeight === null ? <Text style={styles.warning}>{da ? "Angiv vægt over 0 og højst 500 kg med højst tre decimaler." : "Enter weight above 0 and up to 500 kg, with up to three decimals."}</Text> : null}
      {ageGroup === "child" ? (
        <Text testID="burn-child-hold" style={styles.warning}>{da
          ? "Børn kræver særskilt vurdering, herunder vedligeholdelsesvæske. Beregning afventer lokal godkendelse."
          : "Children require separate assessment including maintenance fluids. Calculation awaits local approval."}</Text>
      ) : tbsa !== null && tbsa > 0 && !isBurnFluidRelevant(ageGroup, tbsa) ? (
        <Text testID="burn-threshold-hold" style={styles.warning}>{da
          ? "Under 20 % TBSA vises intet Parkland-estimat for voksne. Vurdér væskebehov særskilt efter lokal instruks."
          : "Below 20% TBSA the adult Parkland estimate is withheld. Assess fluid needs separately under local guidance."}</Text>
      ) : estimateMl !== null ? <View style={styles.surface}>
        <Text testID="burn-estimate-warning" style={styles.warning}>{da?"Nominelt regneeksempel fra skadestidspunktet. Ingen ordination eller infusionshastighed. Forløbet tid og allerede givet væske er ikke fratrukket. Følg lokal instruks og lægelig vurdering.":"Nominal arithmetic from the time of injury. No prescription or infusion rate. Elapsed time and prior fluids are not deducted. Follow local instructions and medical assessment."}</Text>
        <ToolSectionLabel>{da ? "Modificeret Parkland · 24 timer" : "Modified Parkland · 24 hours"}</ToolSectionLabel>
        <Text testID="burn-fluid-total" style={[styles.total,{fontSize:34,lineHeight:40}]}>{fmt(estimateMl, lang)} ml</Text>
        <Subtle>{da
          ? "3 ml × kg × TBSA i procent. RH-kortet har særskilt transportvejledning. Lokal godkendelse af værktøjet er ikke dokumenteret."
          : "3 mL × kg × TBSA in percent. The RH card covers transport separately. Local approval of the tool is undocumented."}</Subtle>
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
  topRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  ageGroup: { flex: 1, flexDirection: "row", gap: 3, minWidth: 0 },
  ageChoice: { flex: 1, minHeight: 44, minWidth: 0, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 3, paddingHorizontal: 3, borderWidth: 1, borderColor: theme.colors.cardBorder, borderRadius: 10, backgroundColor: theme.colors.interactive },
  ageText: { color: theme.colors.text, fontWeight: "800", fontSize: 12 },
  ageHint: { color: theme.colors.mutedText, fontSize: 10, lineHeight: 13 },
  modeButton: { width: 44, minHeight: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.colors.cardBorder, borderRadius: 10, backgroundColor: theme.colors.interactive },
  compactResult: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 2, borderLeftWidth: 2, borderColor: theme.colors.headingAccent },
  tbsaLabel: { color: theme.colors.headingAccent, fontSize: 10, lineHeight: 13, fontWeight: "900", letterSpacing: 0.7 },
  compactButton: { minHeight: 44, minWidth: 44, paddingHorizontal: 5, justifyContent: "center", alignItems: "center", borderWidth: 1, borderRadius: 10, borderColor: theme.colors.cardBorder },
  total: { color: theme.colors.headingAccent, fontSize: 27, fontWeight: "900", fontVariant: ["tabular-nums"], lineHeight: 31 },
  close: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: 1, borderColor: theme.colors.cardBorder, paddingHorizontal: 8 },
  surface: { padding: 8, gap: 7, borderWidth: 1, borderColor: theme.colors.cardBorder, borderRadius: 15, backgroundColor: theme.colors.card },
  partSelected: { backgroundColor: theme.colors.headingAccent, borderColor: theme.colors.headingAccent },
  partTextSelected: { color: theme.colors.onAccent },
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
