import { View, Text, ScrollView } from "react-native";
import { useT } from "../i18n/useT";
import { Background } from "./Background";
import { Screen, Subtle } from "./Ui";
import { ToolSectionLabel, ToolSurface } from "./ToolSurface";
import { theme } from "./theme";

type Props = { reasonDa: string; reasonEn: string; testID?: string };
/** A deliberate output interlock, not a local protocol decision or an alternate recommendation. */
export function ClinicalContainment({ reasonDa, reasonEn, testID = "clinical-containment" }: Props) {
  const { lang } = useT();
  const da = lang === "da";
  return (
    <ToolSurface tone="warning" testID={testID} style={{ gap: 8 }}>
      <View accessibilityRole="alert" accessibilityLiveRegion="polite">
        <ToolSectionLabel>{da ? "Midlertidigt tilbageholdt" : "Temporarily withheld"}</ToolSectionLabel>
        <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: "800", lineHeight: 22 }}>
          {da ? reasonDa : reasonEn}
        </Text>
        <Subtle>{da ? "Brug gældende godkendte lokale instrukser og kontaktveje. En tilbageholdt beregning er ikke et klinisk resultat." : "Use current approved local instructions and contact pathways. A withheld calculation is not a clinical result."}</Subtle>
      </View>
    </ToolSurface>
  );
}

export function ClinicalContainmentPage(props: Props) {
  return <Background><Screen><ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }}><ClinicalContainment {...props}/></ScrollView></Screen></Background>;
}
