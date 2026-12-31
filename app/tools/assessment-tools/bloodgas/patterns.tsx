import { useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View, Switch } from "react-native";
import type { ScrollView as ScrollViewType } from "react-native";

import { interpretAcidBase } from "../../../../src/domain/bloodgas/acidBase";
import { findInfectionPatterns } from "../../../../src/domain/bloodgas/infection";
import { findBloodGasPatterns } from "../../../../src/domain/bloodgas/patterns";
import { VgasPo2Caution } from "../../../../src/features/bloodgas/BloodGasPresentation";
import { ConsultationPanel } from "../../../../src/features/bloodgas/ConsultationPanel";
import { VgasScanner } from "../../../../src/features/bloodgas/VgasScanner";
import { VgasPpjQr } from "../../../../src/features/bloodgas/VgasPpjQr";
import { formatVgasTestNote } from "../../../../src/features/bloodgas/ppjQr";
import { applyConfirmedScan } from "../../../../src/features/bloodgas/scanCandidates";
import { GroupedBloodGasInput } from "../../../../src/features/bloodgas/GroupedBloodGasInput";
import { VGAS_FIELDS } from "../../../../src/features/bloodgas/fieldConfig";
import { getFormSummary } from "../../../../src/features/bloodgas/inputGroups";
import { makeEmptyBloodGasFormValues, parseBloodGasFormValues, validateBloodGasField } from "../../../../src/features/bloodgas/helpers";
import type { BloodGasFieldKey, BloodGasFormValues } from "../../../../src/features/bloodgas/types";
import { useT } from "../../../../src/i18n/useT";
import type { Key } from "../../../../src/i18n/strings";
import { useSettings } from "../../../../src/state/settings";
import { Background } from "../../../../src/ui/Background";
import { PrimaryButton, ResponsiveColumn, ResponsiveColumns, Screen, Subtle } from "../../../../src/ui/Ui";
import { theme } from "../../../../src/ui/theme";

export default function PatternsPage() {
  const { t } = useT();
  const { settings } = useSettings();
  const isDa = settings.language === "da";
  const scrollRef = useRef<ScrollViewType>(null);
  const [form, setForm] = useState<BloodGasFormValues>(makeEmptyBloodGasFormValues());
  const [submitted, setSubmitted] = useState(false);
  const [openResult,setOpenResult] = useState<string|null>(null);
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
  // Scanner remains de-identified test-only; never expose a clinical journal export.
  const ppjTestNote = useMemo(() => scanTest && !reviewPending && !resetPending ? formatVgasTestNote(form) : null, [form, scanTest, reviewPending, resetPending]);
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
    if (!formSummary.issues && formSummary.entered > 0) { setView("result"); setOpenResult(null); scrollRef.current?.scrollTo({ y: 0, animated: false }); }
  };

  const tr = (da:string,en:string) => isDa?da:en;
  const hasLactate = patternCodes.includes("bg_pattern_lactate_elevated") || patternCodes.includes("bg_pattern_lactate_high");
  const shortLabels: Record<string,[string,string]> = {
    bg_pattern_lactate_elevated:["Forhøjet laktat","Raised lactate"],
    bg_pattern_lactate_high:["Markant forhøjet laktat","Markedly raised lactate"],
    bg_pattern_hyponatremia:["Lavt natrium","Low sodium"],
    bg_pattern_renal_impairment:["Mulig nyrepåvirkning","Possible renal impairment"],
    bg_pattern_respiratory_acidosis:["Respiratorisk acidose-mønster","Respiratory acidosis pattern"],
    bg_pattern_metabolic_acidosis:["Metabolisk acidose-mønster","Metabolic acidosis pattern"],
    bg_infection_crp_high:["Høj CRP","High CRP"],
    bg_infection_crp_moderate:["Forhøjet CRP","Raised CRP"],
    bg_infection_uti_pattern:["Nitrit + leukocytter","Nitrite + leukocytes"],
    bg_infection_leukocytes_only:["Leukocytter på urinstix","Leukocytes on dipstick"],
    bg_infection_nitrite_only:["Nitrit på urinstix","Nitrite on dipstick"],
    bg_infection_lactate_elevated:["Forhøjet laktat","Raised lactate"],
  };
  const brief = (code:string) => shortLabels[code] ? shortLabels[code][isDa?0:1] : t(code as Key);
  const headlineCodes = [...patternCodes,...infectionCodes].filter(code =>
    !(acidBaseResult && /acidosis/.test(code)) &&
    !(hasLactate && code==="bg_infection_lactate_elevated") &&
    !(patternCodes.includes("bg_pattern_lactate_high") && code==="bg_pattern_lactate_elevated"));
  const headlines = [...new Set([...(acidBaseResult?[t(acidBaseResult.summaryCode as Key)]:[]), ...headlineCodes.map(brief)])];
  const findings = [...new Set([...patterns,...infection])];
  const resultSection = (id:string,title:string,subtitle:string,children:ReactNode) => {
    const expanded=openResult===id;
    return <View style={{borderBottomWidth:1,borderColor:theme.colors.divider,paddingBottom:expanded?8:2}}>
      <Pressable accessibilityRole="button" accessibilityState={{expanded}} aria-expanded={expanded} accessibilityLabel={title} onPress={()=>setOpenResult(old=>old===id?null:id)} style={({pressed})=>({minHeight:48,justifyContent:"center",opacity:pressed?0.7:1})}>
        <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
          <View style={{flex:1,minWidth:0,gap:2}}><Text style={{color:theme.colors.text,fontSize:15,fontWeight:"800"}}>{title}</Text>{!!subtitle&&!expanded&&<Text style={{color:theme.colors.mutedText,fontSize:12}} numberOfLines={2}>{subtitle}</Text>}</View>
          <Text style={{color:theme.colors.accentMuted,fontSize:19}}>{expanded?"−":"+"}</Text>
        </View>
      </Pressable>
      <View style={{display:expanded?"flex":"none",gap:6,paddingTop:expanded?4:0}} accessibilityElementsHidden={!expanded} importantForAccessibility={expanded?"auto":"no-hide-descendants"}>{children}</View>
    </View>;
  };

  const newSample = () => {
    setForm(makeEmptyBloodGasFormValues()); setScanTest(false); setNitrite(false); setLeukocytes(false);
    setSubmitted(false); setReviewPending(false); setView("input"); setOpenResult(null); setResetPending(false); setSampleId(id=>id+1); scrollRef.current?.scrollTo({y:0,animated:false});
  };
  return <Background><Screen style={{gap:6,paddingTop:6,paddingBottom:0}}>
    <View testID="vgas-toolbar" style={{gap:6,flexShrink:0}}>
      {resetPending&&!reviewPending&&<View style={{gap:6}}><Subtle>{isDa?"Alle værdier og den kliniske kontekst slettes. Fortsæt kun ved en ny prøve.":"All values and clinical context will be cleared. Continue only for a new sample."}</Subtle><PrimaryButton label={isDa?"Ryd prøve":"Clear sample"} onPress={newSample}/><Pressable accessibilityRole="button" onPress={()=>setResetPending(false)} style={{minHeight:44,justifyContent:"center",alignItems:"center"}}><Text style={{color:theme.colors.accentMuted}}>{isDa?"Annuller":"Cancel"}</Text></Pressable></View>}
      <View style={{flexDirection:"row",gap:6}}>
        {(["input","result"] as const).map(key=>key === "result" && ppjTestNote ? <VgasPpjQr key={ppjTestNote} note={ppjTestNote} isDa={isDa} /> : <Pressable key={key} accessibilityRole="button" accessibilityState={{selected:view===key,disabled:key==="result"&&(reviewPending||scanTest)}} disabled={key==="result"&&(reviewPending||scanTest)} onPress={()=>{if(key==="result")assess();else{setView("input");setSubmitted(false);scrollRef.current?.scrollTo({y:0,animated:false});}}} style={{flex:1,minHeight:44,justifyContent:"center",alignItems:"center",borderRadius:12,borderWidth:1,borderColor:view===key?theme.colors.accentMuted:theme.colors.cardBorder,backgroundColor:view===key?theme.colors.accentSurface:theme.colors.card,opacity:key==="result"&&(reviewPending||scanTest)?0.4:1}}><Text style={{color:theme.colors.text,fontWeight:"800"}}>{key==="input"?(isDa?"Prøvesvar":"Readings"):(isDa?"Vurdering":"Assessment")}</Text></Pressable>)}
        <Pressable disabled={reviewPending} accessibilityRole="button" onPress={()=>setResetPending(v=>!v)} style={{minHeight:44,justifyContent:"center",paddingHorizontal:8,flexShrink:0,opacity:reviewPending?0.4:1}}><Text style={{color:theme.colors.accentMuted,fontWeight:"800",fontSize:12}}>{isDa?"Ny prøve":"New sample"}</Text></Pressable>
      </View>
    </View>
    <ScrollView testID="vgas-scroll" ref={scrollRef} style={{flex:1,minHeight:0}} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingTop: 2, paddingBottom: 8 }}>
      <ResponsiveColumns>
        {view === "input" && <ResponsiveColumn>
          <View style={{ gap: 8 }}>
            {!scanTest && (formSummary.entered>0||nitrite||leukocytes) && <Subtle>{isDa?"Fotoaflæsning er kun til anonymiseret test. Vælg Ny prøve for at starte en separat test uden at blande manuelle værdier og fotos.":"Photo entry is for de-identified testing only. Choose New sample to start a separate test without mixing manual values and photos."}</Subtle>}
            {(scanTest||(formSummary.entered===0&&!nitrite&&!leukocytes)) && <VgasScanner key={sampleId} isDa={isDa} form={scanTest?form:makeEmptyBloodGasFormValues()} onConfirm={confirmed => { setForm(current => scanTest ? applyConfirmedScan(current, confirmed) : applyConfirmedScan(makeEmptyBloodGasFormValues(), confirmed)); setScanTest(true); setNitrite(false); setLeukocytes(false); setSubmitted(false); }} onReviewState={pending => { setReviewPending(pending); setSubmitted(false); setResetPending(false); }} />}
            {!reviewPending && <GroupedBloodGasInput values={form} onChange={onChange} isDa={isDa} extraGroups={scanTest?[]:[{
              id:"urine",title:isDa?"Urinstix (valgfrit)":"Urine dipstick (optional)",
              subtitle:[nitrite?t("bg_label_nitrite"):null,leukocytes?t("bg_label_leukocytes"):null].filter(Boolean).join(" · ") || (isDa?"Ikke markeret":"Not marked"),
              content:<>
                <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={{color:theme.colors.text}}>{t("bg_label_nitrite")}</Text><Switch value={nitrite} onValueChange={v=>{setNitrite(v);setSubmitted(false);}} /></View>
                <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={{color:theme.colors.text}}>{t("bg_label_leukocytes")}</Text><Switch value={leukocytes} onValueChange={v=>{setLeukocytes(v);setSubmitted(false);}} /></View>
              </>
            }]}/>}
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
            <View style={{gap:6,borderBottomWidth:1,borderColor:theme.colors.divider,paddingBottom:8}}>
              <Text style={{color:theme.colors.warn,fontWeight:"700",fontSize:12}}>{tr("Vejledende · ikke klinisk valideret","Advisory · not clinically validated")}</Text>
              {!!acidBaseResult?.severityCode&&<Text style={{color:theme.colors.danger,fontWeight:"900",fontSize:17}}>{t(acidBaseResult.severityCode as Key)}</Text>}
              <Text style={{color:theme.colors.text,fontSize:17,fontWeight:"900"}}>{tr("Fund","Findings")}</Text>
              {headlines.length?headlines.map(item=><View key={item} style={{flexDirection:"row",alignItems:"flex-start",gap:7}}><Text style={{color:theme.colors.headingAccent,fontWeight:"800"}}>•</Text><Text style={{flex:1,color:theme.colors.text,fontWeight:"700",fontSize:14,lineHeight:19}}>{item}</Text></View>):<Subtle>{tr("Ingen genkendte mønstre i de indtastede værdier. Manglende værdier er ikke vurderet; udelukker ikke sygdom.","No recognized patterns in entered values. Missing values were not assessed; does not exclude illness.")}</Subtle>}
              <View style={{flexDirection:"row",flexWrap:"wrap",gap:5}}>
                {(["ph","pco2","hco3","k","na","glucose","lactate","crp"] as BloodGasFieldKey[]).filter(k=>form[k].trim()).map(k=><View key={k} style={{flexBasis:"30%",flexGrow:1,minWidth:85,borderRadius:8,backgroundColor:theme.colors.card,padding:7,gap:2}}><Text style={{color:theme.colors.mutedText,fontSize:11}}>{t(VGAS_FIELDS[k].labelKey as Key).replace(/\s*\([^)]*\)\s*$/,"")}</Text><Text style={{color:theme.colors.text,fontWeight:"800",fontSize:15}}>{form[k]} <Text style={{fontWeight:"400",fontSize:11,color:theme.colors.mutedText}}>{VGAS_FIELDS[k].unit}</Text></Text></View>)}
              </View>
              {!acidBaseResult&&<Subtle>{tr("Syre-base: ufuldstændig (pH, pCO₂ og HCO₃ kræves).","Acid-base: incomplete (pH, pCO₂ and HCO₃ required).")}</Subtle>}
              {bounds.length>0&&<Subtle>{tr("Grænseværdier – ikke eksakte tal: ","Measurement limits – not exact readings: ")}{bounds.map(k=>k+": "+form[k]+" "+VGAS_FIELDS[k].unit).join(" · ")}</Subtle>}
              <VgasPo2Caution/>
              {values.crp!==undefined&&<Subtle>{tr("CRP alene afgør ikke infektionstype eller behandling.","CRP alone does not determine infection type or treatment.")}</Subtle>}
            </View>
            <ConsultationPanel key={sampleId} isDa={isDa} values={values} form={form}/>
            <View style={{gap:2}}>
              <Text style={{color:theme.colors.mutedText,fontSize:12,fontWeight:"800"}}>{tr("Uddybning","Details")}</Text>
              {resultSection("acid",tr("Syre-base","Acid-base"),acidBaseResult?t(acidBaseResult.summaryCode as Key):tr("Ufuldstændig","Incomplete"),<>
                {acidBaseResult&&<><Text style={{color:theme.colors.text,fontWeight:"800"}}>{t(acidBaseResult.summaryCode as Key)}</Text><Subtle>{t(acidBaseResult.compensationCode as Key)}</Subtle></>}
                {acidBase.map(item=><Subtle key={item}>{item}</Subtle>)}
                {!acidBaseResult&&<Subtle>{tr("Syre-base kan ikke vurderes fuldt uden pH, pCO₂ og HCO₃.","Full acid-base assessment requires pH, pCO₂ and HCO₃.")}</Subtle>}
              </>)}
              {resultSection("renal",tr("Elektrolytter og nyretal","Electrolytes and renal markers"),electrolytesRenal.length?tr("Fund registreret","Findings present"):tr("Se indtastede værdier","See entered values"),electrolytesRenal.length?electrolytesRenal.map(item=><Subtle key={item}>{item}</Subtle>):<Subtle>{tr("Ingen mønstre i indtastede værdier; manglende værdier er ikke vurderet.","No patterns in entered values; missing values were not assessed.")}</Subtle>)}
              {resultSection("infection",tr("CRP / infektion","CRP / infection"),infectionCodes.map(brief).join(" · "),<>
                {infection.map(item=><Subtle key={item}>{item}</Subtle>)}<Subtle>{tr("CRP alene kan ikke afgøre infektionstype eller behandlingsbehov.","CRP alone cannot determine infection type or treatment need.")}</Subtle>
              </>)}
              {resultSection("all",tr("Alle fund og forbehold","All findings and limitations"),tr("ABCDE · vitalparametre · anamnese","ABCDE · vital signs · history"),<>
                {findings.map(item=><Subtle key={item}>{item}</Subtle>)}
                <Subtle>{tr("Sammenhold med ABCDE, vitalparametre, anamnese og udvikling. Overvej blodketoner ved mistanke om hyperglykæmisk krise, og følg lokale retningslinjer.","Correlate with ABCDE, vital signs, history and clinical progression. Consider blood ketones when hyperglycaemic crisis is suspected, and follow local protocols.")}</Subtle>
              </>)}
            </View>
          </View> : null}
        </ResponsiveColumn>}
      </ResponsiveColumns>
    </ScrollView>
  </Screen></Background>;
}
