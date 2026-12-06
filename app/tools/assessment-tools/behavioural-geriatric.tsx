import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useT } from "../../../src/i18n/useT";
import { useSettings } from "../../../src/state/settings";
import {
  getReference,
  type ReferenceDoc,
} from "../../../src/services/referenceService";
import { Background } from "../../../src/ui/Background";
import { Screen } from "../../../src/ui/Ui";
import { ToolPageHeader } from "../../../src/ui/ToolSurface";
import { theme } from "../../../src/ui/theme";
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
        <View accessibilityRole="tablist" style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingBottom: 8 }}>
          {tabs.map(({ value, name }) => {
            const selected = tab === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityLabel={name}
                accessibilityState={{ selected }}
                onPress={() => {
                  if (!selected) {
                    setTab(value);
                    scroll.current?.scrollTo({ y: 0, animated: false });
                  }
                }}
                style={({ pressed }) => ({
                  flexGrow: 1,
                  flexBasis: "28%",
                  minWidth: 78,
                  paddingVertical: 9,
                  alignItems: "center",
                  justifyContent: "center",
                  minHeight: theme.controlHeight,
                  borderRadius: theme.radii.control,
                  borderWidth: 1,
                  borderColor: selected ? theme.colors.accentMuted : theme.colors.cardBorder,
                  backgroundColor: pressed ? theme.colors.pressed : selected ? theme.colors.accentSurface : theme.colors.card,
                })}
              >
                <Text style={{ color: selected ? theme.colors.headingAccent : theme.colors.text, fontWeight: "900", textAlign: "center" }}>
                  {name}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <ScrollView ref={scroll} contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
          {tab === "bvc" ? (
            <BvcContent lang={lang} reference={references.bvc ?? null} />
          ) : tab === "abcstamp" ? (
            <AbcStampContent lang={lang} reference={references.abcstamp ?? null} />
          ) : (
            <CfsContent lang={lang} reference={references.cfs ?? null} />
          )}
        </ScrollView>
      </Screen>
    </Background>
  );
}
