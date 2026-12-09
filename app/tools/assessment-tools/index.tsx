import { type Href, useRouter } from "expo-router";
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useT } from "../../../src/i18n/useT";
import { Background } from "../../../src/ui/Background";
import { hapticToolOpen } from "../../../src/ui/haptics";
import { HomeIcon, type HomeIconName } from "../../../src/ui/HomeNavigation";
import { runWebRouteTransition, usePressFeedback } from "../../../src/ui/motion";
import { Screen } from "../../../src/ui/Ui";
import { useResponsiveLayout } from "../../../src/ui/responsive";
import { theme } from "../../../src/ui/theme";
import type { Key } from "../../../src/i18n/strings";

type Lang = "da" | "en";
type ToolLink = {
  titleKey: Key;
  path: Extract<Href, string>;
  detail: Record<Lang, string>;
  nativeOnly?: boolean;
};
type ToolGroup = { id: string; label: Record<Lang,string>; icon: HomeIconName; tools: ToolLink[] };

const groups: ToolGroup[] = [
  { id: "trauma", label: { da: "Traume & brandskader", en: "Trauma & burns" }, icon: "clipboard", tools: [
    { titleKey:"tool_burns_title", path:"/tools/brandsaar", detail:{da:"TBSA · væskeestimat",en:"TBSA · fluid estimate"} },
    { titleKey:"tool_spine_title", path:"/tools/assessment-tools/spinal-trauma", detail:{da:"Beslutningsstøtte",en:"Decision support"} },
  ]},
  { id: "clinical", label: { da: "Klinisk vurdering", en: "Clinical assessment" }, icon: "heart", tools: [
    { titleKey:"tool_news2_title", path:"/tools/assessment-tools/news2", detail:{da:"Vitalparametre",en:"Vital signs"} },
    { titleKey:"tool_neuro_title", path:"/tools/assessment-tools/neurological", detail:{da:"NIHSS · PreSS · HINTS",en:"NIHSS · PreSS · HINTS"} },
    { titleKey:"tool_paediatric_title", path:"/tools/assessment-tools/paediatric", detail:{da:"APGAR · FLACC",en:"APGAR · FLACC"} },
    { titleKey:"tool_behaviouralGeriatric_title", path:"/tools/assessment-tools/behavioural-geriatric", detail:{da:"BVC · ABC-STAMP · CFS",en:"BVC · ABC-STAMP · CFS"} },
    { titleKey:"tool_wells_title", path:"/tools/assessment-tools/wells-dvt", detail:{da:"DVT-risiko",en:"DVT probability"} },
    { titleKey:"tool_bloodgas_title", path:"/tools/assessment-tools/bloodgas", detail:{da:"VGAS / CRP",en:"Blood gas / CRP"}, nativeOnly:true },
  ]},
  { id: "reference", label: { da: "Operativt opslagsværk", en: "Operational reference" }, icon: "contact", tools: [
    { titleKey:"tool_radio_reference_title", path:"/tools/assessment-tools/radio", detail:{da:"SINE · talegrupper",en:"SINE · talkgroups"} },
    { titleKey:"tool_legal_reference_title", path:"/tools/assessment-tools/lovgivning", detail:{da:"Samtykke · underretning",en:"Consent · reporting"} },
  ]},
];

function ToolRow({ title, detail, last, onPress }: { title:string; detail:string; last:boolean; onPress:()=>void }) {
  const feedback = usePressFeedback(0.985);
  return <Animated.View style={[!last && styles.divider,feedback.animatedStyle]}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={()=>runWebRouteTransition("forward",onPress)} onPressIn={feedback.onPressIn} onPressOut={feedback.onPressOut}
      style={({pressed})=>[styles.row,pressed && {backgroundColor:theme.colors.pressed}]}>
      <View style={{flex:1,minWidth:0,gap:2}}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
      <Text accessibilityElementsHidden style={styles.chevron}>›</Text>
    </Pressable>
  </Animated.View>;
}

export default function AssessmentToolsPage() {
  const router = useRouter();
  const { lang, t } = useT();
  const language = lang === "da" ? "da" : "en";
  const { isExpanded } = useResponsiveLayout();
  return <Background>
    <Screen style={{paddingTop:8,paddingBottom:4}}>
      <ScrollView testID="assessment-menu-scroll" style={{flex:1,minHeight:0}} contentContainerStyle={{paddingBottom:12,alignItems:"center"}}>
        <View style={{width:"100%",maxWidth:isExpanded?960:560,flexDirection:isExpanded?"row":"column",flexWrap:isExpanded?"wrap":"nowrap",gap:12,alignItems:"flex-start"}}>
          {groups.map(group=>{
            const tools=group.tools.filter(tool=>!tool.nativeOnly||Platform.OS!=="web");
            return <View key={group.id} testID={"assessment-group-"+group.id} style={{width:isExpanded?undefined:"100%",flexBasis:isExpanded?"48%":"auto",flexGrow:isExpanded?1:0,minWidth:0,gap:5}}>
              <View style={styles.sectionHeader}>
                <HomeIcon name={group.icon} color={theme.colors.headingAccent} size={19}/>
                <Text accessibilityRole="header" style={styles.sectionTitle}>{group.label[language]}</Text>
                <Text style={styles.count}>{tools.length}</Text>
              </View>
              <View style={styles.group}>
                {tools.map((tool,index)=><ToolRow key={tool.path} title={t(tool.titleKey)} detail={tool.detail[language]} last={index===tools.length-1} onPress={()=>{hapticToolOpen();router.push(tool.path);}}/>)}
              </View>
            </View>;
          })}
        </View>
      </ScrollView>
    </Screen>
  </Background>;
}

const styles=StyleSheet.create({
  sectionHeader:{flexDirection:"row",alignItems:"center",gap:7,paddingHorizontal:3,minHeight:24},
  sectionTitle:{color:theme.colors.headingAccent,fontSize:11,lineHeight:15,fontWeight:"800",letterSpacing:0.65,textTransform:"uppercase",flex:1},
  count:{color:theme.colors.mutedText,fontSize:11,fontWeight:"700",fontVariant:["tabular-nums"]},
  group:{borderWidth:1,borderColor:theme.colors.cardBorder,borderRadius:14,backgroundColor:theme.colors.card,overflow:"hidden"},
  divider:{borderBottomWidth:1,borderBottomColor:theme.colors.divider},
  row:{minHeight:48,paddingHorizontal:12,paddingVertical:6,flexDirection:"row",alignItems:"center",gap:9},
  title:{color:theme.colors.text,fontSize:15,lineHeight:19,fontWeight:"700"},
  detail:{color:theme.colors.mutedText,fontSize:11,lineHeight:14},
  chevron:{color:theme.colors.accentMuted,fontSize:21,lineHeight:24,fontWeight:"600"},
});
