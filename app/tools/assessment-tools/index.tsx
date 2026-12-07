// app/tools/assessment-tools/index.tsx
import { type Href, useRouter } from "expo-router";
import { Platform, ScrollView, View } from "react-native";
import { useT } from "../../../src/i18n/useT";
import { Background } from "../../../src/ui/Background";
import { hapticToolOpen } from "../../../src/ui/haptics";
import { NavigationCard } from "../../../src/ui/NavigationCard";
import { Screen, Title } from "../../../src/ui/Ui";
import { useResponsiveLayout } from "../../../src/ui/responsive";

type ToolLink = {
  titleKey: any;
  path: Extract<Href, string>;
  nativeOnly?: boolean;
};

export default function AssessmentToolsPage() {
  const router = useRouter();
  const { lang, t } = useT();
  const { isExpanded } = useResponsiveLayout();

  const tools: ToolLink[] = [
    {
      titleKey: "tool_burns_title",
      path: "/tools/brandsaar",
    },
    {
      titleKey: "tool_behaviouralGeriatric_title",
      path: "/tools/assessment-tools/behavioural-geriatric",
    },
    {
      titleKey: "tool_neuro_title",
      path: "/tools/assessment-tools/neurological",
    },
    {
      titleKey: "tool_paediatric_title",
      path: "/tools/assessment-tools/paediatric",
    },
    {
      titleKey: "tool_bloodgas_title",
      path: "/tools/assessment-tools/bloodgas",
      nativeOnly: true,
    },
    {
      titleKey: "tool_wells_title",
      path: "/tools/assessment-tools/wells-dvt",
    },
    {
      titleKey: "tool_spine_title",
      path: "/tools/assessment-tools/spinal-trauma",
    },
    {
      titleKey: "tool_news2_title",
      path: "/tools/assessment-tools/news2",
    },
    {
      titleKey: "tool_radio_reference_title",
      path: "/tools/assessment-tools/radio",
    },
    {
      titleKey: "tool_legal_reference_title",
      path: "/tools/assessment-tools/lovgivning",
    },
  ];

  return (
    <Background>
      <Screen>
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 4,
            paddingTop: Platform.OS === "web" ? 0 : 16,
            paddingBottom: 16,
            alignItems: "center",
          }}
        >
          <View style={{ width: "100%", maxWidth: isExpanded ? 900 : 560, gap: 8 }}>
            <Title
              style={{
                textAlign: "center",
                fontSize: lang === "da" ? 22 : 28,
                lineHeight: lang === "da" ? 27 : 34,
                letterSpacing: lang === "da" ? -0.35 : 0,
              }}
            >
              {t("tool_assessment_title")}
            </Title>


            <View
              style={{
                flexDirection: isExpanded ? "row" : "column",
                flexWrap: isExpanded ? "wrap" : "nowrap",
                gap: 7,
              }}
            >
              {tools.filter((tool) => !tool.nativeOnly || Platform.OS !== "web").map((tool) => (
                <View
                  key={tool.path}
                  style={{
                    flexBasis: isExpanded ? "48%" : "auto",
                    flexGrow: isExpanded ? 1 : 0,
                    width: isExpanded ? undefined : "100%",
                    minWidth: 0,
                  }}
                >
                  <NavigationCard
                    title={t(tool.titleKey)}
                    compact
                    description={undefined}
                    onPress={() => {
                      hapticToolOpen();
                      router.push(tool.path);
                    }}
                  />
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      </Screen>
    </Background>
  );
}
