import { useEffect, useState } from "react";
import { Platform, ScrollView, View } from "react-native";
import { useT } from "../../../src/i18n/useT";
import { useSettings } from "../../../src/state/settings";
import {
  getReference,
  type ReferenceDoc,
} from "../../../src/services/referenceService";
import { Background } from "../../../src/ui/Background";
import { Screen, Subtle } from "../../../src/ui/Ui";
import { AssessmentTabs } from "../../../src/features/assessment-tools/AssessmentTabs";
import NihssContent from "../../../src/features/assessment-tools/NihssContent";
import PressContent from "../../../src/features/assessment-tools/PressContent";
import HintsContent from "../../../src/features/assessment-tools/HintsContent";

type NeurologicalTool = "nihss" | "press" | "hints";

const tabs: readonly { value: NeurologicalTool; name: string }[] = [
  { value: "nihss", name: "NIHSS" },
  { value: "press", name: "PreSS" },
  { value: "hints", name: "HINTS" },
];

export default function Neurological() {
  const { t } = useT();
  const { settings } = useSettings();
  const lang = settings.language === "da" ? "da" : "en";

  const [tool, setTool] = useState<NeurologicalTool>("nihss");

  const [nihssRef, setNihssRef] = useState<ReferenceDoc | null>(null);
  const [pressRef, setPressRef] = useState<ReferenceDoc | null>(null);
  const [hintsRef, setHintsRef] = useState<ReferenceDoc | null>(null);

  useEffect(() => {
    let active = true;

    async function loadReferences() {
      const [nihssData, pressData, hintsData] = await Promise.all([
        getReference("nihss"),
        getReference("press"),
        getReference("hints"),
      ]);

      if (!active) return;

      setNihssRef(nihssData);
      setPressRef(pressData);
      setHintsRef(hintsData);
    }

    loadReferences();

    return () => {
      active = false;
    };
  }, []);

  return (
    <Background>
      <Screen>
        <View style={{ gap: 3, marginTop: Platform.OS === "web" ? 0 : 8 }}>
          <Subtle>{t("neurological_sub")}</Subtle>
        </View>

        <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
          <AssessmentTabs options={tabs} selected={tool} onSelect={setTool} />

          {/* Keep unfinished answers only for this mounted assessment route. */}
          <View style={{display:tool === "nihss" ? "flex":"none"}}><NihssContent lang={lang} reference={nihssRef} /></View>
          <View style={{display:tool === "press" ? "flex":"none"}}><PressContent lang={lang} reference={pressRef} /></View>
          <View style={{display:tool === "hints" ? "flex":"none"}}><HintsContent lang={lang} reference={hintsRef} /></View>
        </ScrollView>
      </Screen>
    </Background>
  );
}
