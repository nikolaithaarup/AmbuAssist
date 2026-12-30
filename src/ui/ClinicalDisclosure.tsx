import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { useContext, useState } from "react";
import {
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useT } from "../i18n/useT";
import { Subtle, Title } from "./Ui";
import { ToolSectionLabel } from "./ToolSurface";
import { theme } from "./theme";
import { useReducedMotionPreference } from "./motion";

export type ClinicalDisclosureSource = {
  id: string;
  title: string;
  subtitle?: string;
  url?: string;
};

export function formatClinicalDisclosureTriggerLabel(
  label: string,
  singularSource: string,
  pluralSources: string,
  sourceCount: number,
) {
  if (sourceCount <= 0) return label;
  const countLabel = sourceCount === 1 ? singularSource : pluralSources;
  return `${label} · ${sourceCount} ${countLabel}`;
}

export function ClinicalDisclosure({
  disclaimer,
  sourcesIntro,
  sources,
  compact = false,
}: {
  disclaimer: string;
  sourcesIntro?: string;
  sources: readonly ClinicalDisclosureSource[];
  compact?: boolean;
}) {
  const { t } = useT();
  const pwa = Platform.OS === "web";
  const reducedMotion = useReducedMotionPreference(pwa);
  const insets=useContext(SafeAreaInsetsContext);
  const [open, setOpen] = useState(false);
  const sourceCount = sources.length;
  const triggerLabel = formatClinicalDisclosureTriggerLabel(
    t("clinical_disclosure_label"),
    t("clinical_disclosure_source"),
    t("clinical_disclosure_sources"),
    sourceCount,
  );
  const close = () => setOpen(false);

  return (
    <>
      <Pressable
        testID="clinical-disclosure-trigger"
        accessibilityRole="button"
        accessibilityLabel={triggerLabel}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          minHeight: 44,
          paddingHorizontal: compact ? 4 : 12,
          paddingVertical: compact ? 6 : 10,
          borderRadius: compact ? 0 : 14,
          borderWidth: compact ? 0 : 1,
          borderColor: compact ? "transparent" : theme.colors.cardBorder,
          backgroundColor: compact ? "transparent" : "rgba(255,255,255,0.035)",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: compact ? "flex-start" : "center",
          alignSelf: compact ? "flex-start" : "stretch",
          gap: 8,
          opacity: pressed ? 0.68 : 1,
        })}
      >
        <Text accessibilityElementsHidden style={{ color: theme.colors.accentMuted, fontSize: 16 }}>ⓘ</Text>
        <Text style={{ color: theme.colors.accentMuted, fontWeight: "800", textAlign: "center", lineHeight: 20 }}>
          {triggerLabel}
        </Text>
      </Pressable>

      <Modal
        testID="clinical-disclosure-modal"
        visible={open}
        transparent
        animationType={pwa && reducedMotion ? "none" : "slide"}
        presentationStyle="overFullScreen"
        onRequestClose={close}
      >
        <View style={{ flex: 1, justifyContent: "flex-end" }}>
          <Pressable
            accessibilityLabel={t("clinical_disclosure_close")}
            onPress={close}
            style={{ ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.58)" }}
          />
          <View
            accessibilityViewIsModal
            style={{
              maxHeight: "88%",
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: theme.colors.cardBorder,
              backgroundColor: theme.colors.card,
              paddingTop: 18,
              paddingLeft: pwa ? "calc(18px + var(--ambu-safe-left, env(safe-area-inset-left, 0px)))" as unknown as number : 18+(insets?.left??0),
              paddingRight: pwa ? "calc(18px + var(--ambu-safe-right, env(safe-area-inset-right, 0px)))" as unknown as number : 18+(insets?.right??0),
              paddingBottom: 12+(insets?.bottom??0),
              gap: 12,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Title style={{ flex: 1, fontSize: 21 }}>{t("clinical_disclosure_title")}</Title>
              <Pressable
                testID="clinical-disclosure-close"
                accessibilityRole="button"
                accessibilityLabel={t("clinical_disclosure_close")}
                onPress={close}
                style={({ pressed }) => ({
                  minWidth: 48,
                  minHeight: 48,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 14,
                  backgroundColor: "rgba(255,255,255,0.06)",
                  opacity: pressed ? 0.65 : 1,
                })}
              >
                <Text style={{ color: theme.colors.text, fontSize: 22, fontWeight: "800" }}>×</Text>
              </Pressable>
            </View>

            <ScrollView
              testID="clinical-disclosure-scroll"
              contentContainerStyle={{ gap: 22, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
            >
              <View style={{ gap: 8 }}>
                <ToolSectionLabel>{t("tool_disclaimer_title")}</ToolSectionLabel>
                {disclaimer ? (
                  <Text style={{ color: theme.colors.text, fontSize: 14, lineHeight: 21 }}>{disclaimer}</Text>
                ) : (
                  <Subtle>{t("clinical_disclosure_missing_disclaimer")}</Subtle>
                )}
              </View>

              <View style={{ gap: 8 }}>
                <ToolSectionLabel>{t("tool_sources_title")}</ToolSectionLabel>
                {sourcesIntro ? <Subtle>{sourcesIntro}</Subtle> : null}
                {sourceCount > 0 ? sources.map((source) => (
                  <Pressable
                    key={source.id}
                    accessibilityRole={source.url ? "link" : undefined}
                    accessibilityLabel={source.subtitle ? `${source.title}. ${source.subtitle}` : source.title}
                    disabled={!source.url}
                    onPress={async () => {
                      if (!source.url) return;
                      try {
                        if (!(await Linking.canOpenURL(source.url))) throw new Error("unsupported");
                        await Linking.openURL(source.url);
                      } catch {
                        Alert.alert(t("clinical_disclosure_link_error"), source.url);
                      }
                    }}
                    style={({ pressed }) => ({
                      minHeight: 48,
                      paddingVertical: 10,
                      borderBottomWidth: 1,
                      borderBottomColor: theme.colors.divider,
                      opacity: pressed ? 0.68 : 1,
                    })}
                  >
                    <Text style={{ color: theme.colors.text, fontWeight: "800", lineHeight: 20 }}>{source.title}</Text>
                    {source.subtitle ? <Subtle style={{ marginTop: 3 }}>{source.subtitle}</Subtle> : null}
                    {source.url ? (
                      <Text style={{ color: theme.colors.accentMuted, fontWeight: "800", marginTop: 7 }}>
                        {t("clinical_disclosure_open_source")}
                      </Text>
                    ) : null}
                  </Pressable>
                )) : (
                  <Subtle>{t("clinical_disclosure_no_sources")}</Subtle>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}
