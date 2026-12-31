import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, Switch } from "react-native";
import type { ScrollView as ScrollViewType } from "react-native";






import { VgasScanner } from "../../../../src/features/bloodgas/VgasScanner";
import { VgasPpjQr } from "../../../../src/features/bloodgas/VgasPpjQr";
import { formatVgasTestNote } from "../../../../src/features/bloodgas/ppjQr";
import { applyConfirmedScan } from "../../../../src/features/bloodgas/scanCandidates";
import { GroupedBloodGasInput } from "../../../../src/features/bloodgas/GroupedBloodGasInput";
import { VGAS_FIELDS } from "../../../../src/features/bloodgas/fieldConfig";
import { getFormSummary } from "../../../../src/features/bloodgas/inputGroups";
import { makeEmptyBloodGasFormValues, validateBloodGasField } from "../../../../src/features/bloodgas/helpers";
import type { BloodGasFieldKey, BloodGasFormValues } from "../../../../src/features/bloodgas/types";
import { useT } from "../../../../src/i18n/useT";
import type { Key } from "../../../../src/i18n/strings";
import { useSettings } from "../../../../src/state/settings";
import { Background } from "../../../../src/ui/Background";
import { ClinicalContainment } from "../../../../src/ui/ClinicalContainment";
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

  const formSummary = useMemo(() => getFormSummary(form), [form]);
  // Scanner remains de-identified test-only; never expose a clinical journal export.
  const ppjTestNote = useMemo(() => scanTest && !reviewPending && !resetPending ? formatVgasTestNote(form) : null, [form, scanTest, reviewPending, resetPending]);
  const onChange = (key: BloodGasFieldKey, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setSubmitted(false);
  };

  const assess = () => {
    if (reviewPending || scanTest) return;
    setSubmitted(true);
    if (!formSummary.issues && formSummary.entered > 0) { setView("result"); scrollRef.current?.scrollTo({ y: 0, animated: false }); }
  };

  const tr = (da: string, en: string) => isDa ? da : en;
  const newSample = () => {
    setForm(makeEmptyBloodGasFormValues()); setScanTest(false); setNitrite(false); setLeukocytes(false);
    setSubmitted(false); setReviewPending(false); setView("input"); setResetPending(false); setSampleId(id=>id+1); scrollRef.current?.scrollTo({y:0,animated:false});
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
            <ClinicalContainment testID="vgas-interpretation-containment" reasonDa="Automatiske fortolkninger, referencemarkeringer og konsultationsråd er tilbageholdt. Sammenhold alle målinger med apparatet og godkendte lokale laboratoriereferencer." reasonEn="Automatic interpretations, reference flags and consultation advice are withheld. Compare every reading with the instrument and approved local laboratory references." />
            <Text style={{ color:theme.colors.text, fontSize:17,fontWeight:"900" }}>{tr("Indtastede værdier · ingen fortolkning","Entered readings · no interpretation")}</Text>
            <View style={{flexDirection:"row",flexWrap:"wrap",gap:5}}>
              {(Object.keys(form) as BloodGasFieldKey[]).filter(k=>form[k].trim()).map(k=><View testID={"vgas-raw-"+k} key={k} style={{flexBasis:"30%",flexGrow:1,minWidth:85,borderRadius:8,backgroundColor:theme.colors.card,padding:7,gap:2}}>
                <Text style={{color:theme.colors.mutedText,fontSize:11}}>{t(VGAS_FIELDS[k].labelKey as Key).replace(/\s*\([^)]*\)\s*$/, "")}</Text><Text style={{color:theme.colors.text,fontWeight:"800",fontSize:15}}>{form[k]} <Text style={{fontWeight:"400",fontSize:11,color:theme.colors.mutedText}}>{VGAS_FIELDS[k].unit}</Text></Text>
              </View>)}
            </View>
            {bounds.length>0&&<Subtle>{tr("Grænseværdier – ikke eksakte tal: ","Measurement limits – not exact readings: ")}{bounds.map(k=>k+": "+form[k]+" "+VGAS_FIELDS[k].unit).join(" · ")}</Subtle>}
            {form.crp.trim() && <Subtle>{tr("CRP alene afgør ikke infektionstype eller behandling.","CRP alone does not determine infection type or treatment.")}</Subtle>}
            {(nitrite || leukocytes) && <Subtle>{tr("Markerede urinstix-observationer: ","Marked dipstick observations: ")}{[nitrite?t("bg_label_nitrite"):null,leukocytes?t("bg_label_leukocytes"):null].filter(Boolean).join(" · ")}</Subtle>}
          </View> : null}
        </ResponsiveColumn>}
      </ResponsiveColumns>
    </ScrollView>
  </Screen></Background>;
}
