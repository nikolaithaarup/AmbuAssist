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
import ApgarContent from "../../../src/features/assessment-tools/ApgarContent";
import FlaccContent from "../../../src/features/assessment-tools/FlaccContent";

type PaediatricTool = "apgar" | "flacc";

const tabs: readonly { value: PaediatricTool; name: string }[] = [
  { value: "apgar", name: "APGAR" },
  { value: "flacc", name: "FLACC" },
];

export default function Paediatric() {
  const { t } = useT();
  const { settings } = useSettings();
  const lang = settings.language === "da" ? "da" : "en";

  const [tool, setTool] = useState<PaediatricTool>("apgar");
  const [apgarRef, setApgarRef] = useState<ReferenceDoc | null>(null);
  const [flaccRef, setFlaccRef] = useState<ReferenceDoc | null>(null);

  useEffect(() => {
    let active = true;

    async function loadReferences() {
      const [apgarData, flaccData] = await Promise.all([
        getReference("apgar"),
        getReference("flacc"),
      ]);

      if (!active) return;

      setApgarRef(apgarData);
      setFlaccRef(flaccData);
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
          <Subtle>{t("paediatric_sub")}</Subtle>
        </View>

        <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
          <AssessmentTabs options={tabs} selected={tool} onSelect={setTool} />

          {/* Keep unfinished answers only for this mounted assessment route. */}
          <View style={{display:tool === "apgar" ? "flex":"none"}}><ApgarContent lang={lang} reference={apgarRef} /></View>
          <View style={{display:tool === "flacc" ? "flex":"none"}}><FlaccContent lang={lang} reference={flaccRef} /></View>
        </ScrollView>
      </Screen>
    </Background>
  );
}
