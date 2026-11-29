import { View } from "react-native";
import { ECG_PATH } from "./ecgWave";
export default function StaticEcg({color}:{color:string}) {
  return <View pointerEvents="none" style={{width:"100%",alignItems:"center",marginVertical:5}} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <svg width="236" height="46" viewBox="0 0 236 68" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" style={{maxWidth:"100%"}}>
      <path d={ECG_PATH} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  </View>;
}
