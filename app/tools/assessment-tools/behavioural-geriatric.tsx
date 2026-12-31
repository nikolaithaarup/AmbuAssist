import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useT } from "../../../src/i18n/useT";
import { useSettings } from "../../../src/state/settings";
import {
  getReference,
  type ReferenceDoc,
} from "../../../src/services/referenceService";
import { Background } from "../../../src/ui/Background";
import { Screen } from "../../../src/ui/Ui";
import { ToolPageHeader } from "../../../src/ui/ToolSurface";
import { AssessmentTabs } from "../../../src/features/assessment-tools/AssessmentTabs";
import BvcContent from "../../../src/features/assessment-tools/BvcContent";
import CfsContent from "../../../src/features/assessment-tools/CfsContent";
import AbcStampContent from "../../../src/features/assessment-tools/AbcStampContent";

type ToolTab = "bvc" | "abcstamp" | "cfs";
const tabs: { value: ToolTab; name: string }[] = [
  { value: "bvc", name: "BVC" },
  { value: "abcstamp", name: "ABC-STAMP" },
  { value: "cfs", name: "CFS" },
];

export default function BehaviouralGeriatric() {
  const { t } = useT();
  const { settings } = useSettings();
  const lang = settings.language === "da" ? "da" : "en";

  const [tab, setTab] = useState<ToolTab>("bvc");

  const [references, setReferences] = useState<Partial<Record<ToolTab, ReferenceDoc | null>>>({});
  const scroll = useRef<ScrollView>(null);

  useEffect(() => {
    let active = true;
    for (const { value } of tabs) {
      // References load independently so an unavailable document never hides another.
      void getReference(value).then((doc) => {
        if (active) setReferences((current) => ({ ...current, [value]: doc }));
      }).catch(() => {
        // The assessment still works with its built-in text.
      });
    }
    return () => { active = false; };
  }, []);

  return (
    <Background>
      <Screen>
        <ToolPageHeader title={t("behaviouralGeriatric_title")} subtitle={t("behaviouralGeriatric_sub")} />
        <AssessmentTabs options={tabs} selected={tab} onSelect={(value) => {
          if (tab !== value) {
            setTab(value);
            scroll.current?.scrollTo({ y: 0, animated: false });
          }
        }} />
        <ScrollView ref={scroll} contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
          {/* Keep unfinished answers only for this mounted assessment route. */}
          <View style={{display:tab === "bvc" ? "flex":"none"}}><BvcContent lang={lang} reference={references.bvc ?? null} /></View>
          <View style={{display:tab === "abcstamp" ? "flex":"none"}}><AbcStampContent lang={lang} reference={references.abcstamp ?? null} /></View>
          <View style={{display:tab === "cfs" ? "flex":"none"}}><CfsContent lang={lang} reference={references.cfs ?? null} /></View>
        </ScrollView>
      </Screen>
    </Background>
  );
}
