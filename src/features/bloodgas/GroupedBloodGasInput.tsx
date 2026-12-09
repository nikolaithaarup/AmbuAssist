import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { theme } from "../../ui/theme";
import { BloodGasInputCard } from "./BloodGasInputCard";
import { VGAS_FIELDS } from "./fieldConfig";
import { getGroupSummary, VGAS_INPUT_GROUPS } from "./inputGroups";
import type { BloodGasFieldKey, BloodGasFormValues } from "./types";

type Props = { values: BloodGasFormValues; onChange: (key: BloodGasFieldKey, value: string) => void; isDa: boolean; excludeCrp?: boolean; flat?: boolean; extraGroups?: {id:string;title:string;subtitle?:string;content:ReactNode}[] };

export function GroupedBloodGasInput({ values, onChange, isDa, excludeCrp = false, flat = false, extraGroups = [] }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  return <View style={{ gap: 3 }}>{VGAS_INPUT_GROUPS.filter(group => !excludeCrp || group.id !== "infection").map((group) => {
    if (flat) return <View key={group.id} style={{gap:6,borderBottomWidth:1,borderBottomColor:theme.colors.divider,paddingBottom:10}}><BloodGasInputCard values={values} onChange={onChange} fields={group.fields} title={isDa ? group.titleDa : group.titleEn} compact /></View>;
    const expanded = open === group.id;
    const summary = getGroupSummary(group.fields, values);
    const summaryText = `${summary.entered}/${summary.total} ${isDa ? "værdier" : "values"}`;
    const preview = group.fields.filter(k=>values[k].trim()).map(k=> {
      const names: Partial<Record<BloodGasFieldKey,string>> = {ph:"pH",pco2:"pCO₂",po2:"pO₂",hco3:"HCO₃",be:"BE",so2:"sO₂",na:"Na",k:"K",ca:"Ca",cl:"Cl",glucose:isDa?"Glukose":"Glucose",lactate:isDa?"Laktat":"Lactate",urea:"Urea",creatinine:isDa?"Kreatinin":"Creatinine",hct:"Hct",hgb:"Hgb",crp:"CRP"};
      return (names[k]??k)+" "+values[k]+(VGAS_FIELDS[k].unit?" "+VGAS_FIELDS[k].unit:"");
    }).join(" · ");
    const issueText = summary.issues ? `${summary.issues} ${isDa ? summary.issues === 1 ? "værdi skal kontrolleres" : "værdier skal kontrolleres" : summary.issues === 1 ? "value needs checking" : "values need checking"}` : "";
    return <View key={group.id} style={{ borderBottomWidth: 1, borderBottomColor: theme.colors.divider, paddingBottom: expanded ? 8 : 3 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={isDa ? group.titleDa : group.titleEn} accessibilityState={{ expanded }} aria-expanded={expanded} onPress={() => setOpen(current => current === group.id ? null : group.id)} style={({ pressed }) => ({ minHeight: 48, justifyContent: "center", opacity: pressed ? 0.72 : 1 })}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: "800" }}>{isDa ? group.titleDa : group.titleEn}</Text>
            <Text style={{ color: theme.colors.mutedText, fontSize: 12 }}>{preview && !expanded ? preview : summaryText}{issueText ? ` · ${issueText}` : ""}</Text>
          </View>
          <Text style={{ color: issueText ? theme.colors.danger : theme.colors.accentMuted, fontSize: 20 }}>{expanded ? "−" : "+"}</Text>
        </View>
      </Pressable>
      {expanded ? <View style={{ marginTop: 4 }}><BloodGasInputCard values={values} onChange={onChange} fields={group.fields} embedded compact /></View> : null}
    </View>;
  })}{extraGroups.map(group => { const expanded = open === group.id; return <View key={group.id} style={{borderBottomWidth:1,borderBottomColor:theme.colors.divider,paddingBottom:expanded?8:3}}><Pressable accessibilityRole="button" accessibilityLabel={group.title} accessibilityState={{expanded}} aria-expanded={expanded} onPress={()=>setOpen(current=>current===group.id?null:group.id)} style={{minHeight:48,justifyContent:"center"}}><View style={{flexDirection:"row",alignItems:"center",gap:10}}><View style={{flex:1,gap:3}}><Text style={{color:theme.colors.text,fontSize:16,fontWeight:"800"}}>{group.title}</Text>{!!group.subtitle&&<Text style={{color:theme.colors.mutedText,fontSize:12}}>{group.subtitle}</Text>}</View><Text style={{color:theme.colors.accentMuted,fontSize:20}}>{expanded?"−":"+"}</Text></View></Pressable>{expanded&&<View style={{marginTop:4,gap:8}}>{group.content}</View>}</View> })}</View>;
}
