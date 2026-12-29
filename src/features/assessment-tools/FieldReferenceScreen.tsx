import { useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useT } from "../../i18n/useT";
import { externalLink } from "../../ui/externalLink";
import { Background } from "../../ui/Background";
import { Screen, Subtle } from "../../ui/Ui";
import { theme } from "../../ui/theme";
import { fieldReferences, type FieldReference } from "./FieldReferenceContent";

export default function FieldReferenceScreen({ kind }: { kind: FieldReference["id"] }) {
  const { lang, t } = useT();
  const reference = fieldReferences[lang === "da" ? "da" : "en"][kind];
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <Background>
      <Screen>
        <ScrollView
          testID={`field-reference-${kind}`}
          contentContainerStyle={{ paddingBottom: 20 }}
        >
          <Subtle style={{ marginHorizontal: 5, marginBottom: 4 }}>
            {reference.note}
          </Subtle>
          {reference.sections.map((section) => {
            const open = expanded === section.id;
            return (
              <View
                key={section.id}
                style={{
                  borderBottomWidth: 1,
                  borderBottomColor: theme.colors.cardBorder,
                }}
              >
                <Pressable
                  testID={`field-reference-toggle-${section.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={section.title}
                  accessibilityState={{ expanded: open }}
                  aria-expanded={open}
                  onPress={() => setExpanded(open ? null : section.id)}
                  style={({ pressed }) => ({
                    minHeight: 50, paddingVertical: 9, paddingHorizontal: 10, gap: 10,
                    flexDirection: "row", alignItems: "center",
                    backgroundColor: pressed ? theme.colors.pressed : open ? theme.colors.accentSurface : "transparent",
                  })}
                >
                  <Text style={{ flex: 1, minWidth: 0, color: open ? theme.colors.headingAccent : theme.colors.text, fontSize: 15, lineHeight: 21, fontWeight: "800" }}>
                    {section.title}
                  </Text>
                  <Text accessible={false} importantForAccessibility="no" style={{ color: theme.colors.headingAccent, fontSize: 19 }}>
                    {open ? "−" : "+"}
                  </Text>
                </Pressable>
                {open ? (
                  <View testID={`field-reference-panel-${section.id}`} style={{ marginLeft: 10, marginVertical: 8, paddingLeft: 10, paddingRight: 8, gap: 8, borderLeftWidth: 2, borderLeftColor: theme.colors.accentMuted }}>
                    {section.paragraphs.map((paragraph) => (
                      <Text key={paragraph} style={{ color: theme.colors.text, fontSize: 14, lineHeight: 21 }}>{paragraph}</Text>
                    ))}
                    {section.links.map(({ label, url }) => (
                      <Pressable
                        key={label}
                        accessibilityRole="link"
                        {...externalLink(url, () => void Linking.openURL(url).catch(() => Alert.alert(t("clinical_disclosure_link_error"), url)))}
                        style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", opacity: pressed ? 0.65 : 1 })}
                      >
                        <Text style={{ color: theme.colors.headingAccent, fontWeight: "700", fontSize: 13, textDecorationLine: "underline" }}>
                          {label} ↗
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </ScrollView>
      </Screen>
    </Background>
  );
}
