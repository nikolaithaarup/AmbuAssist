import { View } from "react-native";
// Static approximation of the splash ECG for native builds without an SVG dependency.
const points=[[2,34],[55,34],[62,31],[70,26],[78,31],[87,34],[104,34],[110,41],[118,5],[127,63],[135,34],[149,34],[157,29],[169,21],[181,29],[190,34],[234,34]];
export default function StaticEcg({color}:{color:string}) {
  const scale=0.72;
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{height:49,width:236*scale,alignSelf:"center",marginVertical:5}}>
    {points.slice(1).map(([x,y],i)=>{const [a,b]=points[i];const dx=(x-a)*scale,dy=(y-b)*scale,len=Math.hypot(dx,dy);return <View key={i} style={{position:"absolute",left:(a+x)*scale/2-len/2,top:(b+y)*scale/2-0.8,width:len+0.6,height:1.6,borderRadius:1,backgroundColor:color,transform:[{rotate:Math.atan2(dy,dx)+"rad"}]}}/>;})}
  </View>;
}
