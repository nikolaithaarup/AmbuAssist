import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useT } from "../../i18n/useT";
import type { Key } from "../../i18n/strings";
import type { ReferenceDoc } from "../../services/referenceService";
import { ClinicalContainment } from "../../ui/ClinicalContainment";
import { ClinicalDisclosure } from "../../ui/ClinicalDisclosure";
import { Subtle, Title } from "../../ui/Ui";
import { ToolActionButton, ToolSectionLabel, ToolSurface } from "../../ui/ToolSurface";
import { theme } from "../../ui/theme";
import { hapticReset } from "../../ui/haptics";

type Level = {
  score: number;
  titleKey: Key;
  descKey: Key;
};

type Props = {
  lang: "en" | "da";
  reference: ReferenceDoc | null;
};

const levels: Level[] = [
  { score: 1, titleKey: "cfs_1_title", descKey: "cfs_1_desc" },
  { score: 2, titleKey: "cfs_2_title", descKey: "cfs_2_desc" },
  { score: 3, titleKey: "cfs_3_title", descKey: "cfs_3_desc" },
  { score: 4, titleKey: "cfs_4_title", descKey: "cfs_4_desc" },
  { score: 5, titleKey: "cfs_5_title", descKey: "cfs_5_desc" },
  { score: 6, titleKey: "cfs_6_title", descKey: "cfs_6_desc" },
  { score: 7, titleKey: "cfs_7_title", descKey: "cfs_7_desc" },
  { score: 8, titleKey: "cfs_8_title", descKey: "cfs_8_desc" },
  { score: 9, titleKey: "cfs_9_title", descKey: "cfs_9_desc" },
];

export default function CfsContent({ lang, reference }: Props) {
  const { t } = useT();
  const [selected, setSelected] = useState<number | null>(null);

  const picked = levels.find((level) => level.score === selected);
  const directSources = [
    {
      id: "cfs-official",
      title: t("cfs_source_1_title"),
      subtitle: t("cfs_source_1_sub"),
      url: "https://www.dal.ca/sites/gmr/our-tools/clinical-frailty-scale.html",
    },
    {
      id: "cfs-danish",
      title: t("cfs_source_2_title"),
      subtitle: t("cfs_source_2_sub"),
      url: "https://doi.org/10.1186/s12877-021-02222-w",
    },
  ];
  const regionalSources = (reference?.sources ?? []).flatMap((source) => {
    const title = source.title?.[lang] || source.title?.en || "";
    const url = source.url?.[lang] || source.url?.en;
    if (!title || directSources.some((known) => known.title === title || known.url === url)) return [];
    return [{ id: source.id, title, subtitle: source.subtitle?.[lang] || source.subtitle?.en, url }];
  });

  function reset() {
    hapticReset();
    setSelected(null);
  }

  return (
    <View style={{ width: "100%", maxWidth: 780, alignSelf: "center", gap: 9 }}>
      <View style={{ gap: 3, paddingHorizontal: 2 }}>
        <Title style={{ fontSize: 17, lineHeight: 22 }}>{t("cfs_title")}</Title>
        <Subtle style={{ fontSize: 13, lineHeight: 18 }}>{t("cfs_sub")}</Subtle>
        <Subtle style={{ fontSize: 13, lineHeight: 18 }}>{t("cfs_note")}</Subtle>
      </View>

      <ClinicalContainment testID="cfs-containment" reasonDa="Beskrivelserne kan kun ses som reference. Klinisk CFS-score afventer verificeret anvendelsesområde og vurdering af personens habitualtilstand." reasonEn="Descriptors are reference only. Clinical CFS scoring awaits verified eligibility and assessment of usual baseline status." />
      <ToolSurface>
        <ToolSectionLabel>{t("cfs_pickTitle")}</ToolSectionLabel>
        <Subtle>{t("cfs_pickSub")}</Subtle>
        {picked ? (
          <View accessibilityLiveRegion="polite" testID="cfs-selection">
            <Text style={{ color: theme.colors.headingAccent, fontWeight: "900", fontSize: 16 }}>
              {(lang === "da" ? "Valgt referencebeskrivelse: " : "Selected reference descriptor: ") + t(picked.titleKey)}
            </Text>
            <ToolActionButton label={t("reset")} onPress={reset} tone="secondary" compact />
          </View>
        ) : null}
        <View accessibilityRole="radiogroup" accessibilityLabel={t("cfs_title")}>
          {levels.map((level) => {
            const active = selected === level.score;
            const title = t(level.titleKey);
            const description = t(level.descKey);

            return (
              <Pressable
                key={level.score}
                testID={`cfs-level-${level.score}`}
                accessibilityRole="radio"
                accessibilityLabel={`CFS ${level.score}: ${title}. ${description}`}
                accessibilityState={{ checked: active }}
                aria-checked={active}
                onPress={() => setSelected(level.score)}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "flex-start",
                  minHeight: 48,
                  gap: 10,
                  paddingVertical: 9,
                  paddingHorizontal: 10,
                  borderBottomWidth: 1,
                  borderBottomColor: theme.colors.cardBorder,
                  backgroundColor: pressed ? theme.colors.pressed : active ? theme.colors.accentSurface : "transparent",
                })}
              >
                <Text style={{ minWidth: 24, color: theme.colors.headingAccent, fontSize: 18, fontWeight: "900" }}>
                  {level.score}
                </Text>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: "900" }}>
                    {title}{active ? " ✓" : ""}
                  </Text>
                  <Text style={{ color: theme.colors.mutedText, fontSize: 14, lineHeight: 20 }}>
                    {description}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        <Subtle>{t("cfs_result_disclaimer")}</Subtle>
      </ToolSurface>

      <ClinicalDisclosure
        disclaimer={reference?.disclaimer?.[lang] || t("cfs_page_disclaimer")}
        sourcesIntro={reference?.sourcesSub?.[lang] || t("cfs_sources_sub")}
        sources={[...directSources, ...regionalSources]}
      />
    </View>
  );
}
