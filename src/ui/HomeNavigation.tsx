import { useContext, useState } from "react";
import { Platform, Pressable, Text, View, type ViewStyle } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { theme } from "./theme";
import { useReducedMotionPreference } from "./motion";

const shapes = {
  percent: [[[5,19],[19,5]],[[7,3],[10,4],[11,7],[10,10],[7,11],[4,10],[3,7],[4,4],[7,3]],[[17,13],[20,14],[21,17],[20,20],[17,21],[14,20],[13,17],[14,14],[17,13]]],
  tag: [[[3,3],[13,3],[22,12],[12,22],[3,13],[3,3]],[[7,8],[8,7],[9,8],[8,9],[7,8]]],
  search: [[[18,18],[22,22]],[[11,3],[15,4],[18,7],[19,11],[18,15],[15,18],[11,19],[7,18],[4,15],[3,11],[4,7],[7,4],[11,3]]],
  near: [[[3,11],[21,3],[13,21],[11,13],[3,11]]],
  down: [[[6,9],[12,15],[18,9]]],
  up: [[[6,15],[12,9],[18,15]]],
  home: [[[3,11],[12,3],[21,11]],[[5,10],[5,21],[10,21],[10,14],[14,14],[14,21],[19,21],[19,10]]],
  star: [[[12,2],[15,9],[22,9],[17,14],[19,22],[12,17],[5,22],[7,14],[2,9],[9,9],[12,2]]],
  settings: [[[4,6],[20,6]],[[4,12],[20,12]],[[4,18],[20,18]],[[8,3],[8,9]],[[16,9],[16,15]],[[10,15],[10,21]]],
  contact: [[[3,5],[21,5],[21,17],[11,17],[6,22],[6,17],[3,17],[3,5]],[[7,9],[17,9]],[[7,13],[14,13]]],
  heart: [[[12,21],[3,12],[2,7],[5,4],[9,4],[12,7],[15,4],[19,4],[22,7],[21,12],[12,21]],[[4,12],[8,12],[10,9],[12,15],[15,11],[20,11]]],
  pin: [[[12,22],[5,12],[4,8],[6,4],[12,2],[18,4],[20,8],[19,12],[12,22]],[[12,6],[15,9],[12,12],[9,9],[12,6]]],
  bolt: [[[13,2],[4,14],[11,14],[10,22],[20,10],[13,10],[13,2]]],
  drop: [[[12,2],[5,11],[4,16],[7,21],[12,22],[17,21],[20,16],[19,11],[12,2]]],
  vial: [[[7,3],[17,3]],[[9,3],[9,10],[6,18],[7,21],[17,21],[18,18],[15,10],[15,3]],[[8,15],[16,15]]],
  phone: [[[6,3],[3,6],[4,12],[8,17],[14,21],[19,21],[21,17],[16,13],[13,16],[8,11],[10,8],[6,3]]],
  clipboard: [[[8,4],[4,4],[4,22],[20,22],[20,4],[16,4]],[[8,2],[16,2],[16,7],[8,7],[8,2]],[[8,12],[16,12]],[[8,16],[16,16]]],
  grid: [[[3,3],[10,3],[10,10],[3,10],[3,3]],[[14,3],[21,3],[21,10],[14,10],[14,3]],[[3,14],[10,14],[10,21],[3,21],[3,14]],[[14,14],[21,14],[21,21],[14,21],[14,14]]]
} as const;
export type HomeIconName = keyof typeof shapes;
export function HomeIcon({name,color=theme.colors.accentMuted,size=22}:{name:HomeIconName;color?:string;size?:number}) {
  const scale=size/24;
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{width:size,height:size}}>
    {shapes[name].flatMap((path,i)=>path.slice(1).map(([x,y],j)=>{const [a,b]=path[j];const dx=(x-a)*scale,dy=(y-b)*scale,len=Math.hypot(dx,dy);return <View key={i+"-"+j} style={{position:"absolute",left:(a+x)*scale/2-len/2,top:(b+y)*scale/2-0.8,width:len+0.5,height:1.6,borderRadius:1,backgroundColor:color,transform:[{rotate:Math.atan2(dy,dx)+"rad"}]}}/>;}))}
  </View>;
}
export function iconForTool(path:string):HomeIconName {
  if(path.endsWith("/cardiac-resus"))return "heart";
  if(path.endsWith("/destination"))return "pin";
  if(path.endsWith("/weight-joule-dose"))return "bolt";
  if(path.endsWith("/trombolysis"))return "drop";
  if(path.includes("/bloodgas"))return "vial";
  if(path.endsWith("/support-numbers"))return "phone";
  if(path.endsWith("/crew-perks") || path.endsWith("/crew-perk"))return "percent";
  if(path.endsWith("/exams"))return "clipboard";
  return "grid";
}
export type HomeTab = "home"|"favourites"|"settings"|"contact";
export function HomeBottomBar({active,onSelect,isDa}:{active:HomeTab;onSelect:(tab:HomeTab)=>void;isDa:boolean}) {
  const items: {key:HomeTab;icon:HomeIconName;label:string}[]=[
    {key:"home",icon:"home",label:isDa?"Hjem":"Home"},
    {key:"favourites",icon:"star",label:isDa?"Favoritter":"Favourites"},
    {key:"settings",icon:"settings",label:isDa?"Indstillinger":"Settings"},
    {key:"contact",icon:"contact",label:isDa?"Kontakt":"Contact"}
  ];
  const [availableWidth, setAvailableWidth] = useState(0);
  const insets = useContext(SafeAreaInsetsContext);
  // Use one bottom inset, not safe area + screen padding + footer padding.
  // CSS follows the live browser safe area (including installed iOS PWAs).
  const bottomPadding = Platform.OS === "web"
    ? ({ paddingBottom: "max(4px, var(--ambu-safe-bottom, env(safe-area-inset-bottom, 0px)))" } as unknown as ViewStyle)
    : { paddingBottom: Math.max(4, insets?.bottom ?? 0) };
  const reducedMotion = useReducedMotionPreference();
  const narrow = availableWidth > 0 && availableWidth < 340;
  return <View testID="ambu-bottom-bar-shell" style={[{width:"100%",alignItems:"center",flexShrink:0,paddingHorizontal:4,paddingTop:1},bottomPadding]}>
    <View testID="ambu-bottom-navigation" onLayout={event=>{const width=event.nativeEvent.layout.width;if(width>0)setAvailableWidth(old=>Math.abs(old-width)>1?width:old);}} style={{alignSelf:"center",width:"100%",maxWidth:560,minWidth:0,flexDirection:"row",padding:1,gap:2,borderWidth:1,borderColor:theme.colors.cardBorder,borderRadius:17,backgroundColor:theme.colors.cardElevated}}>
    {items.map(item=>{const selected=active===item.key;const color=selected?theme.colors.headingAccent:theme.colors.mutedText;return <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{selected}} accessibilityLabel={item.label} onPress={()=>onSelect(item.key)} style={({pressed})=>({flex:1,minWidth:0,minHeight:44,borderRadius:14,paddingHorizontal:2,paddingVertical:2,alignItems:"center",justifyContent:"center",gap:1,backgroundColor:selected?theme.colors.accentSurface:"transparent",opacity:pressed?0.86:1,transform:[{scale:pressed&&!reducedMotion?0.97:1}]})}><HomeIcon name={item.icon} color={color} size={narrow?18:19}/><Text numberOfLines={2} style={{fontSize:narrow?10:11,lineHeight:narrow?12:14,textAlign:"center",color,fontWeight:selected?"700":"500"}}>{item.label}</Text></Pressable>;})}
    </View>
  </View>;
}
