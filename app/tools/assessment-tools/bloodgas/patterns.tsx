import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, Switch } from "react-native";
import type { ScrollView as ScrollViewType } from "react-native";

import { interpretAcidBase } from "../../../../src/domain/bloodgas/acidBase";
import { findInfectionPatterns } from "../../../../src/domain/bloodgas/infection";
import { findBloodGasPatterns } from "../../../../src/domain/bloodgas/patterns";
import { ResultSection, VgasPo2Caution } from "../../../../src/features/bloodgas/BloodGasPresentation";
import { ConsultationPanel } from "../../../../src/features/bloodgas/ConsultationPanel";
import { VgasScanner } from "../../../../src/features/bloodgas/VgasScanner";
import { applyConfirmedScan } from "../../../../src/features/bloodgas/scanCandidates";
import { BloodGasInputCard } from "../../../../src/features/bloodgas/BloodGasInputCard";
import { GroupedBloodGasInput } from "../../../../src/features/bloodgas/GroupedBloodGasInput";
import { VGAS_FIELDS } from "../../../../src/features/bloodgas/fieldConfig";
import { getFormSummary } from "../../../../src/features/bloodgas/inputGroups";
import { makeEmptyBloodGasFormValues, parseBloodGasFormValues, validateBloodGasField } from "../../../../src/features/bloodgas/helpers";
import type { BloodGasFieldKey, BloodGasFormValues } from "../../../../src/features/bloodgas/types";
import { useT } from "../../../../src/i18n/useT";
import type { Key } from "../../../../src/i18n/strings";
import { useSettings } from "../../../../src/state/settings";
import { Background } from "../../../../src/ui/Background";
import { CollapsibleCard } from "../../../../src/ui/CollapsibleCard";
import { PrimaryButton, ResponsiveColumn, ResponsiveColumns, Screen, Subtle } from "../../../../src/ui/Ui";
import { theme } from "../../../../src/ui/theme";

export default function PatternsPage() {
  const { t } = useT();
  const { settings } = useSettings();
  const isDa = settings.language === "da";
  const scrollRef = useRef<ScrollViewType>(null);
  const [form, setForm] = useState<BloodGasFormValues>(makeEmptyBloodGasFormValues());
  const [submitted, setSubmitted] = useState(false);
  const [view, setView] = useState<"input"|"result">("input");
  const [resetPending, setResetPending] = useState(false);
  const [sampleId, setSampleId] = useState(0);
  const [reviewPending, setReviewPending] = useState(false);
  const [scanTest, setScanTest] = useState(false);
  const [nitrite, setNitrite] = useState(false);
  const [leukocytes, setLeukocytes] = useState(false);
  const bounds = (Object.keys(form) as BloodGasFieldKey[]).filter(key => validateBloodGasField(key, form[key]) === "bounded");

  const values = useMemo(() => parseBloodGasFormValues(form), [form]);
  const formSummary = useMemo(() => getFormSummary(form), [form]);
  const patternCodes = useMemo(() => findBloodGasPatterns(values).filter(code => !["bg_pattern_hypoxemia", "bg_pattern_low_so2", "bg_pattern_hhs", "bg_pattern_dehydration", "bg_pattern_dka"].includes(code)), [values]);
  const infectionCodes = useMemo(() => findInfectionPatterns(values, nitrite, leukocytes).filter(code => code !== "bg_infection_stress_hyperglycemia"), [values, nitrite, leukocytes]);
  const acidBaseResult = useMemo(() => interpretAcidBase(values), [values]);
  const patterns = patternCodes.map((code) => t(code as Key));
  const infection = infectionCodes.map((code) => t(code as Key));
  const acidBase = patternCodes.filter((code) => /acidosis|dka/.test(code)).map((code) => t(code as Key));
  const electrolytesRenal = patternCodes.filter((code) => /hyponatremia|renal/.test(code)).map((code) => t(code as Key));

  const onChange = (key: BloodGasFieldKey, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setSubmitted(false);
  };

  const assess = () => {
    if (reviewPending || scanTest) return;
    setSubmitted(true);
    if (!formSummary.issues && formSummary.entered > 0) { setView("result"); scrollRef.current?.scrollTo({ y: 0, animated: false }); }
  };

  const concise = [...new Set([...patterns, ...infection])];

  const newSample = () => {
    setForm(makeEmptyBloodGasFormValues()); setScanTest(false); setNitrite(false); setLeukocytes(false);
    setSubmitted(false); setReviewPending(false); setView("input"); setResetPending(false); setSampleId(id=>id+1);
  };
  return <Background><Screen style={{gap:8}}>
    <View style={{gap:6}}>
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8}}>
        <Text style={{color:theme.colors.text,fontSize:24,fontWeight:"900"}}>VGAS / CRP</Text>
        <Pressable disabled={reviewPending} accessibilityRole="button" onPress={()=>setResetPending(v=>!v)} style={{minHeight:44,justifyContent:"center",paddingHorizontal:10,opacity:reviewPending?0.4:1}}><Text style={{color:theme.colors.accentMuted,fontWeight:"800"}}>{isDa?"Ny prøve":"New sample"}</Text></Pressable>
      </View>
      {resetPending&&!reviewPending&&<View style={{gap:6}}><Subtle>{isDa?"Alle værdier og den kliniske kontekst slettes. Fortsæt kun ved en ny prøve.":"All values and clinical context will be cleared. Continue only for a new sample."}</Subtle><PrimaryButton label={isDa?"Ryd prøve":"Clear sample"} onPress={newSample}/><Pressable accessibilityRole="button" onPress={()=>setResetPending(false)} style={{minHeight:44,justifyContent:"center",alignItems:"center"}}><Text style={{color:theme.colors.accentMuted}}>{isDa?"Annuller":"Cancel"}</Text></Pressable></View>}
      <View style={{flexDirection:"row",gap:6}}>
        {(["input","result"] as const).map(key=><Pressable key={key} accessibilityRole="button" accessibilityState={{selected:view===key,disabled:key==="result"&&(reviewPending||scanTest)}} disabled={key==="result"&&(reviewPending||scanTest)} onPress={()=>{if(key==="result")assess();else{setView("input");setSubmitted(false);scrollRef.current?.scrollTo({y:0,animated:false});}}} style={{flex:1,minHeight:44,justifyContent:"center",alignItems:"center",borderRadius:12,borderWidth:1,borderColor:view===key?theme.colors.accentMuted:theme.colors.cardBorder,backgroundColor:view===key?theme.colors.accentSurface:theme.colors.card,opacity:key==="result"&&(reviewPending||scanTest)?0.4:1}}><Text style={{color:theme.colors.text,fontWeight:"800"}}>{key==="input"?(isDa?"Prøvesvar":"Readings"):(isDa?"Vurdering":"Assessment")}</Text></Pressable>)}
      </View>
    </View>
    <ScrollView ref={scrollRef} contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
      <ResponsiveColumns>
        {view === "input" && <ResponsiveColumn>
          <View style={{ gap: 8 }}>
            {!scanTest && (formSummary.entered>0||nitrite||leukocytes) && <Subtle>{isDa?"Fotoaflæsning er kun til anonymiseret test. Vælg Ny prøve for at starte en separat test uden at blande manuelle værdier og fotos.":"Photo entry is for de-identified testing only. Choose New sample to start a separate test without mixing manual values and photos."}</Subtle>}
            {(scanTest||(formSummary.entered===0&&!nitrite&&!leukocytes)) && <VgasScanner key={sampleId} isDa={isDa} form={scanTest?form:makeEmptyBloodGasFormValues()} onConfirm={confirmed => { setForm(current => scanTest ? applyConfirmedScan(current, confirmed) : applyConfirmedScan(makeEmptyBloodGasFormValues(), confirmed)); setScanTest(true); setNitrite(false); setLeukocytes(false); setSubmitted(false); }} onReviewState={pending => { setReviewPending(pending); setSubmitted(false); setResetPending(false); }} />}
            {!reviewPending && <><GroupedBloodGasInput values={form} onChange={onChange} isDa={isDa} excludeCrp />
            <BloodGasInputCard values={form} onChange={onChange} fields={["crp"]} title="CRP" compact />
            {!scanTest && <CollapsibleCard title={isDa ? "Urinstix (valgfrit)" : "Urine dipstick (optional)"}><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={{color:theme.colors.text}}>{t("bg_label_nitrite")}</Text><Switch value={nitrite} onValueChange={v=>{setNitrite(v);setSubmitted(false);}} /></View><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={{color:theme.colors.text}}>{t("bg_label_leukocytes")}</Text><Switch value={leukocytes} onValueChange={v=>{setLeukocytes(v);setSubmitted(false);}} /></View></CollapsibleCard>}</> }
            {!reviewPending && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Text style={{ color: theme.colors.accentMuted, fontWeight: "700" }}>{isDa ? `${formSummary.entered} indtastet` : `${formSummary.entered} entered`}</Text>
              {formSummary.issues ? <Text style={{ color: theme.colors.danger, fontWeight: "800" }}>{isDa ? `${formSummary.issues} skal kontrolleres` : `${formSummary.issues} need checking`}</Text> : null}
            </View>}
            {!reviewPending && !scanTest && <PrimaryButton label={isDa ? "Vurdér prøvesvar" : "Assess results"} onPress={assess} />}
            {scanTest && !reviewPending && <><Subtle>{isDa ? "Testaflæsning · ingen klinisk vurdering." : "Test reading · no clinical assessment."}</Subtle><Subtle>{isDa?"Tilføj flere fotos af samme anonymiserede prøve, eller vælg Ny prøve øverst.":"Add more photos of the same de-identified sample, or choose New sample above."}</Subtle></>}
            {!reviewPending && bounds.length > 0 && <Subtle>{isDa ? "Grænseværdier er bevaret, men ikke med i talbaseret vurdering. Resultatet er ufuldstændigt." : "Measurement limits are retained but excluded from numeric assessment. Results are incomplete."} {bounds.map(key => key + ": " + form[key]).join(" · ")}</Subtle>}
            {submitted && formSummary.issues ? <Text style={{ color: theme.colors.danger, fontWeight: "800" }}>{isDa ? "Ret markerede værdier før vurdering." : "Correct marked values before assessment."}</Text> : null}
            {submitted && !formSummary.issues && formSummary.entered === 0 ? <Text style={{ color: theme.colors.danger, fontWeight: "800" }}>{isDa ? "Indtast mindst én værdi." : "Enter at least one value."}</Text> : null}
          </View>
        </ResponsiveColumn>}

        {view === "result" && <ResponsiveColumn>
          {submitted && !reviewPending && !scanTest && !formSummary.issues && formSummary.entered > 0 ? <View style={{ gap: 12 }}>
            <View style={{ gap: 8, paddingTop: 2 }}>
              <Text style={{color:theme.colors.warn,fontWeight:"800"}}>{isDa?"Vejledende · ikke klinisk valideret":"Advisory · not clinically validated"}</Text>
              {!!acidBaseResult?.severityCode&&<Text style={{color:theme.colors.danger,fontWeight:"900",fontSize:17}}>{t(acidBaseResult.severityCode as Key)}</Text>}
              {bounds.length>0&&<Subtle>{isDa?"Grænseværdier – ikke eksakte tal: ":"Measurement limits – not exact readings: "}{bounds.map(k=>k+": "+form[k]+" "+VGAS_FIELDS[k].unit).join(" · ")}</Subtle>}
              <VgasPo2Caution/>
              {concise.length ? concise.map((item, index) => <Text key={`${item}-${index}`} style={{ color: theme.colors.text, lineHeight: 21 }}>• {item}</Text>) : <Subtle>{isDa ? "Ingen mønstre fundet ud fra indtastede præcise værdier. Det udelukker ikke sygdom." : "No patterns found from the entered exact values. This does not exclude illness."}</Subtle>}
            </View>

            <ResultSection label={isDa ? "Supplér efter klinisk behov" : "Consider further assessment"}>
              <Text style={{ color: theme.colors.mutedText, lineHeight: 20 }}>{isDa ? "Sammenhold med ABCDE, vitalparametre, anamnese og udvikling. Overvej blodketoner ved mistanke om hyperglykæmisk krise, og følg lokale retningslinjer." : "Correlate with ABCDE, vital signs, history and clinical progression. Consider blood ketones when hyperglycaemic crisis is suspected, and follow local protocols."}</Text>
            </ResultSection>
            <ConsultationPanel key={sampleId} isDa={isDa} values={values} form={form}/>
            <CollapsibleCard title={isDa ? "Syre-base" : "Acid-base"}>
              <ResultSection label={isDa ? "Fund" : "Findings"}>{acidBaseResult && <View style={{gap:5}}><Text style={{color:theme.colors.text,fontWeight:"800"}}>{t(acidBaseResult.summaryCode as Key)}</Text><Text style={{color:theme.colors.mutedText}}>{t(acidBaseResult.compensationCode as Key)}</Text>{!!acidBaseResult.severityCode && <Text style={{color:theme.colors.danger}}>{t(acidBaseResult.severityCode as Key)}</Text>}</View>}{acidBase.length ? acidBase.map((item, i) => <Text key={i} style={{ color: theme.colors.mutedText, lineHeight: 20 }}>• {item}</Text>) : !acidBaseResult && <Subtle>{isDa ? "Syre-base kan ikke vurderes fuldt uden pH, pCO₂ og HCO₃." : "Full acid-base assessment requires pH, pCO₂ and HCO₃."}</Subtle>}</ResultSection>
            </CollapsibleCard>

            <CollapsibleCard title={isDa ? "VGAS og iltning" : "VGAS and oxygenation"}><VgasPo2Caution /></CollapsibleCard>

            <CollapsibleCard title={isDa ? "Elektrolytter og nyretal" : "Electrolytes and renal markers"}>{electrolytesRenal.length ? electrolytesRenal.map((item, i) => <Text key={i} style={{ color: theme.colors.mutedText, lineHeight: 20 }}>• {item}</Text>) : <Subtle>{isDa ? "Ingen mønstre i de indtastede værdier; manglende værdier er ikke vurderet." : "No patterns in entered values; missing values were not assessed."}</Subtle>}</CollapsibleCard>

            <CollapsibleCard title={isDa ? "CRP / infektion" : "CRP / infection"}>
              {infection.length ? infection.map((item, i) => <Text key={i} style={{ color: theme.colors.mutedText, lineHeight: 20 }}>• {item}</Text>) : <Subtle>{isDa ? "CRP alene kan ikke afgøre infektionstype eller behandlingsbehov." : "CRP alone cannot determine infection type or treatment need."}</Subtle>}
            </CollapsibleCard>
          </View> : null}
        </ResponsiveColumn>}
      </ResponsiveColumns>
    </ScrollView>
  </Screen></Background>;
}
