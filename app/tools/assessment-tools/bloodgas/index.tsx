import { useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
import { BloodGasPageHeader } from "../../../../src/features/bloodgas/BloodGasPresentation";
import { useSettings } from "../../../../src/state/settings";
import { Platform } from "react-native";
import { useT } from "../../../../src/i18n/useT";
import { Background } from "../../../../src/ui/Background";
import { NavigationCard } from "../../../../src/ui/NavigationCard";
import { Screen } from "../../../../src/ui/Ui";

const TOOLS = [
  { titleKey: "tool_bg_patterns_title", path: "/tools/assessment-tools/bloodgas/patterns" },
  { titleKey: "tool_bg_acidbase_title", path: "/tools/assessment-tools/bloodgas/acid-base" },
  { titleKey: "tool_bg_infection_title", path: "/tools/assessment-tools/bloodgas/infection" },
] as const;

export default function BloodGasPage() {
  const router = useRouter();
  const { t } = useT();
  const { settings } = useSettings();
  const scanAvailable = Platform.OS === "web" && process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW === "1";

  return (
    <Background>
      <Screen>
        <BloodGasPageHeader title={t("tool_bloodgas_title")} />
        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
          <View style={{ gap: 8 }}>
            {TOOLS.map((tool) => (
              <NavigationCard
                key={tool.path}
                title={tool.path.endsWith("/patterns") ? (scanAvailable ? (settings.language === "da" ? "VGAS / CRP · Scan eller indtast" : "Blood gas / CRP · Scan or enter") : "VGAS / CRP") : t(tool.titleKey)}
                compact
                onPress={() => router.push(tool.path)}
              />
            ))}
          </View>
        </ScrollView>
      </Screen>
    </Background>
  );
}
