import { useRouter } from "expo-router";
import { AboutSupportScreen } from "../../src/features/support/AboutSupportScreen";
import { HomeBottomBar } from "../../src/ui/HomeNavigation";
import { useSettings } from "../../src/state/settings";
export default function ContactPage() {
  const router = useRouter();
  const { settings } = useSettings();
  return <AboutSupportScreen initialSection="contact" footer={<HomeBottomBar active="contact" isDa={settings.language==="da"} onSelect={tab=>{if(tab!=="contact")router.replace({pathname:"/home",params:{tab}});}}/>}/>;
}
