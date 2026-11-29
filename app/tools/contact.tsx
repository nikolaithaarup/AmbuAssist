import { useRouter } from "expo-router";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AboutSupportScreen } from "../../src/features/support/AboutSupportScreen";
import { HomeBottomBar } from "../../src/ui/HomeNavigation";
import { useSettings } from "../../src/state/settings";
import { theme } from "../../src/ui/theme";

export default function ContactPage() {
  const router = useRouter();
  const { settings } = useSettings();
  return <View style={{flex:1,backgroundColor:theme.colors.backgroundBase}}>
    <AboutSupportScreen initialSection="contact"/>
    <SafeAreaView edges={["bottom","left","right"]} style={{backgroundColor:theme.colors.backgroundBase,paddingHorizontal:14}}>
      <HomeBottomBar active="contact" isDa={settings.language==="da"} onSelect={tab=>{if(tab!=="contact")router.replace({pathname:"/home",params:{tab}});}}/>
    </SafeAreaView>
  </View>;
}
