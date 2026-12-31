import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { pneumoniaScores } from "../../domain/bloodgas/consultation";
import { Input, Subtle } from "../../ui/Ui";
import { theme } from "../../ui/theme";
import { CollapsibleCard } from "../../ui/CollapsibleCard";
import { parseMeasurementBound, parseNumber } from "./helpers";
import type { BloodGasFormValues, ParsedBloodGasValues } from "./types";

type Context = "pneumonia" | "diabetes" | "infection" | "renal" | "respiratory";
const contexts: [Context,string,string][] = [
  ["pneumonia","Pneumoni","Pneumonia"], ["diabetes","Diabetes / metabolisk","Diabetes / metabolic"],
  ["infection","Infektion","Infection"], ["renal","Nyre / væske","Renal / fluid"], ["respiratory","Respiration","Respiratory"],
];

function Toggle({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={onPress} style={({pressed})=>({
    minHeight:44,justifyContent:"center",paddingHorizontal:10,paddingVertical:7,borderRadius:12,
    borderWidth:1,borderColor:selected?theme.colors.accentMuted:theme.colors.cardBorder,
    backgroundColor:selected?theme.colors.accentSurface:theme.colors.card,opacity:pressed?0.7:1,
  })}><Text style={{color:theme.colors.text,fontWeight:"700"}}>{label}</Text></Pressable>;
}

export function ConsultationPanel({isDa, values, form}: {isDa:boolean; values:ParsedBloodGasValues; form:BloodGasFormValues}) {
  const tr = (da:string,en:string) => isDa?da:en;
  const [context,setContext]=useState<Context[]>([]);
  const [openPrompt,setOpenPrompt]=useState<string|null>(null);
  const [showContexts,setShowContexts]=useState(false);
  const [adultCap,setAdultCap]=useState(false);
  const [confusion,setConfusion]=useState<boolean|null>(null);
  const [vitals,setVitals]=useState({age:"",rf:"",sys:"",dia:""});
  const score=pneumoniaScores({adultCap:context.includes("pneumonia")&&adultCap,confusion,age:parseNumber(vitals.age),
    respiratoryRate:parseNumber(vitals.rf),systolic:parseNumber(vitals.sys),diastolic:parseNumber(vitals.dia),urea:values.urea});
  const prompts: [string,string][]=[];
  const glucoseBound = parseMeasurementBound(form.glucose);
  if(context.includes("diabetes") || (values.glucose !== undefined && values.glucose >= 11.1) || (glucoseBound?.operator === ">" && glucoseBound.value >= 11.1)) prompts.push(
    [tr("Ketoner og diabetesanamnese","Ketones and diabetes history"),tr("Overvej blodketoner, insulin, SGLT2-hæmmere, væskestatus og debut. DKA/HHS kan ikke fastslås ud fra VGAS alene.","Consider blood ketones, insulin, SGLT2 inhibitors, hydration and onset. VGAS alone cannot establish DKA/HHS.")]);
  if(context.includes("pneumonia")||context.includes("respiratory")) prompts.push(
    [tr("Respiration","Respiration"),tr("Sammenhold RF, SpO₂, iltbehov, respirationsarbejde, auskultation og habitualtilstand.","Correlate respiratory rate, SpO₂, oxygen requirement, work of breathing, auscultation and baseline.")]);
  if(context.includes("infection")||context.includes("pneumonia")||values.crp!==undefined) prompts.push(
    [tr("Infektionsfokus og almen tilstand","Infection source and general condition"),tr("Overvej symptomvarighed, temperatur, vitalparametre, mental status og mulig organpåvirkning. CRP alene afgør ikke infektionstype eller behandling.","Consider duration, temperature, vital signs, mental status and possible organ dysfunction. CRP alone does not determine infection type or treatment.")]);
  if(context.includes("renal")||values.creatinine!==undefined||values.urea!==undefined) prompts.push(
    [tr("Nyrefunktion og væskestatus","Renal function and hydration"),tr("Sammenhold med tidligere kreatinin, diurese, væskeindtag/tab og medicin. En enkelt værdi fastslår ikke akut nyreskade.","Compare baseline creatinine, urine output, fluid intake/loss and medications. A single value cannot establish acute kidney injury.")]);
  if(values.k!==undefined && (values.k<3.5||values.k>4.4)) prompts.push(
    [tr("Kalium og EKG","Potassium and ECG"),tr("Sammenhold med EKG, symptomer, nyrefunktion, medicin og prøvekvalitet. Overvej om værdien skal verificeres efter lokal instruks.","Correlate ECG, symptoms, renal function, medications and sample quality. Consider verification per local guidance.")]);
  if(values.lactate!==undefined && values.lactate>2) prompts.push(
    [tr("Laktat i klinisk kontekst","Lactate in clinical context"),tr("Vurdér perfusion, respiration, kramper, medicin og prøvetagning. Laktat alene fastslår ikke sepsis.","Assess perfusion, respiration, seizures, medications and sampling. Lactate alone does not establish sepsis.")]);
  return <View style={{gap:5}}>
    <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:6}}>
      <Text style={{flex:1,color:theme.colors.text,fontWeight:"800",fontSize:17}}>{tr("Til lægekonference","For medical consultation")}</Text>
      <Pressable accessibilityRole="button" accessibilityState={{expanded:showContexts}} aria-expanded={showContexts} onPress={()=>setShowContexts(v=>!v)} style={{minHeight:44,justifyContent:"center",paddingHorizontal:6}}><Text style={{color:theme.colors.accentMuted,fontWeight:"800",fontSize:13}}>{showContexts?tr("Skjul","Hide"):tr("Kontekst +","Context +")}</Text></Pressable>
    </View>
    <Subtle>{tr("Overvejelser – ikke diagnoser eller visitationsbeslutninger.","Considerations, not diagnoses or disposition decisions.")}</Subtle>
    {!showContexts&&context.length>0&&<Subtle>{contexts.filter(([key])=>context.includes(key)).map(([,da,en])=>tr(da,en)).join(" · ")}</Subtle>}
    {showContexts&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>{contexts.map(([key,da,en])=><Toggle key={key} label={tr(da,en)} selected={context.includes(key)} onPress={()=>{setContext(old=>old.includes(key)?old.filter(x=>x!==key):[...old,key]);if(key==="pneumonia"){setAdultCap(false);setConfusion(null);setVitals({age:"",rf:"",sys:"",dia:""});}}}/>)}</View>}
    {prompts.map(([title,detail])=>{const expanded=openPrompt===title;return <View key={title} style={{gap:2,borderBottomWidth:1,borderColor:theme.colors.divider,paddingBottom:expanded?7:0}}>
      <Pressable accessibilityRole="button" accessibilityState={{expanded}} aria-expanded={expanded} onPress={()=>setOpenPrompt(old=>old===title?null:title)} style={{minHeight:44,justifyContent:"center"}}><View style={{flexDirection:"row",alignItems:"center",gap:7}}><Text style={{color:theme.colors.headingAccent,fontWeight:"800"}}>•</Text><Text style={{flex:1,color:theme.colors.text,fontWeight:"700",fontSize:14}}>{title}</Text><Text style={{color:theme.colors.accentMuted,fontSize:18}}>{expanded?"−":"+"}</Text></View></Pressable>
      {expanded&&<Subtle>{detail}</Subtle>}
    </View>})}
    {!prompts.length&&<Subtle>{tr("Vælg kontekst for relevante overvejelser.","Choose context for relevant considerations.")}</Subtle>}
    {context.includes("pneumonia")&&<CollapsibleCard title="CRB-65 / CURB-65">
      <Subtle>{tr("Kun ved klinisk diagnosticeret samfundserhvervet pneumoni hos voksne. CRB-65 anvendes typisk i primærsektoren; CURB-65 inkluderer karbamid. Ikke en selvstændig beslutning om transport eller hjemmebehandling.","Only for clinically diagnosed community-acquired pneumonia in adults. CRB-65 is generally used in primary care; CURB-65 includes urea. Not a standalone transport or home-treatment decision.")}</Subtle>
      <Toggle label={tr("Voksen med klinisk diagnosticeret pneumoni","Adult with clinically diagnosed pneumonia")} selected={adultCap} onPress={() => {
        setAdultCap(v => !v);
        setConfusion(null);
        setVitals({ age: "", rf: "", sys: "", dia: "" });
      }}/>
      {adultCap&&<>
        <Text style={{color:theme.colors.text,fontWeight:"700"}}>{tr("Ny konfusion / AMT ≤8","New confusion / AMT ≤8")}</Text>
        <View style={{flexDirection:"row",gap:6}}>{([null,false,true] as const).map(v=><Toggle key={String(v)} label={v===null?tr("Ukendt","Unknown"):v?tr("Ja","Yes"):tr("Nej","No")} selected={confusion===v} onPress={()=>setConfusion(v)}/>)}</View>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{([["age",tr("Alder (år)","Age (years)")],["rf","RF / min"],["sys",tr("Systolisk BT","Systolic BP")],["dia",tr("Diastolisk BT","Diastolic BP")]] as const).map(([key,label])=><View key={key} style={{flexBasis:"45%",flexGrow:1,gap:3}}><Text style={{color:theme.colors.text,fontWeight:"700"}}>{label}</Text><Input accessibilityLabel={label} value={vitals[key]} onChangeText={v=>setVitals(old=>({...old,[key]:v}))} keyboardType="number-pad" placeholder="—"/></View>)}</View>
        <Subtle>{tr("Karbamid fra prøven","Urea from sample")}: {form.urea||"—"} mmol/L</Subtle>
        {score&&<View style={{gap:5}}>
          <Text style={{color:theme.colors.text,fontWeight:"800",fontSize:17}}>CRB-65: {score.crb===null?tr("Ufuldstændig","Incomplete"):score.crb+"/4"}</Text>
          <Text style={{color:theme.colors.text,fontWeight:"800",fontSize:17}}>CURB-65: {score.curb===null?tr("Ufuldstændig","Incomplete"):score.curb+"/5"}</Text>
          <Subtle>{tr("Manglende kriterier giver aldrig 0 point. Sammenhold score med klinik, komorbiditet og lokale instrukser.","Missing criteria never count as zero. Interpret alongside clinical assessment, comorbidity and local guidance.")}</Subtle>
        </View>}
        {!score&&<Subtle>{tr("Kontrollér alder; scoringen gælder kun voksne.","Check age; scoring is for adults only.")}</Subtle>}
      </>}
      <Subtle>{tr("Kilde: NICE NG250 (2025), boks 1 og 2; sundhed.dk, Lægehåndbogen: Lungebetændelse. Lokal klinisk validering mangler.","Source: NICE NG250 (2025), boxes 1 and 2; sundhed.dk pneumonia handbook. Local clinical validation pending.")}</Subtle>
    </CollapsibleCard>}
  </View>;
}
