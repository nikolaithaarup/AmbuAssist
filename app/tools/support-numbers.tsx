import { useEffect, useMemo, useState } from "react";
import {
  ScrollView,
  Text,
  View,
} from "react-native";

import { CONTACT_CONTEXT, withPublicContext } from "../../src/data/regionalSources";
import { TROMBOLYSIS_CONTEXT } from "../../src/data/trombolysisSources";
import { SUPPORT_NUMBERS_FALLBACK } from "../../src/data/supportNumbersFallback";
import { useT } from "../../src/i18n/useT";
import { openPhoneNumber } from "../../src/services/phoneAction";
import {
  getReference,
  type ReferenceDoc,
} from "../../src/services/referenceService";
import {
  getSupportNumbers,
  type SupportNumber,
} from "../../src/services/supportNumbers";
import { useSettings } from "../../src/state/settings";
import { Background } from "../../src/ui/Background";
import { ClinicalDisclosure } from "../../src/ui/ClinicalDisclosure";
import { Screen, Subtle } from "../../src/ui/Ui";
import { useResponsiveLayout } from "../../src/ui/responsive";
import {
  ToolActionButton,
  ToolPageHeader,
  ToolSectionLabel,
  ToolSurface,
} from "../../src/ui/ToolSurface";
import { theme } from "../../src/ui/theme";

function normalizePhone(phone: string) {
  const trimmed = String(phone ?? "").trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("+")) return trimmed;
  return `+45${trimmed.replace(/\s+/g, "")}`;
}

export default function SupportNumbersPage() {
  const { settings } = useSettings();
  const { t } = useT();
  const lang = settings.language === "da" ? "da" : "en";
  const { isExpanded } = useResponsiveLayout();

  const [reference, setReference] = useState<ReferenceDoc | null>(null);
  const [numbers, setNumbers] = useState<SupportNumber[]>(
    SUPPORT_NUMBERS_FALLBACK.map((item) => ({
      ...item,
      phone: normalizePhone(item.phone),
    })),
  );
  const [loading, setLoading] = useState(false);
  const [refreshingFromBackend, setRefreshingFromBackend] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadNumbersFromBackend() {
      try {
        setRefreshingFromBackend(true);
        const backendNumbers = await getSupportNumbers();

        if (!active) return;

        // An explicitly disabled directory is a valid, empty result.
        setNumbers(
          backendNumbers.map((item) => ({
            ...item,
            phone: normalizePhone(item.phone),
          })),
        );
      } catch (error) {
        console.error("Error refreshing support numbers:", error);
      } finally {
        if (active) {
          setRefreshingFromBackend(false);
          setLoading(false);
        }
      }
    }

    async function loadReferenceData() {
      try {
        const referenceData = await getReference("support_numbers");
        if (!active) return;
        setReference(referenceData);
      } catch (error) {
        console.error("Error loading support reference:", error);
      }
    }

    loadNumbersFromBackend();
    loadReferenceData();

    return () => {
      active = false;
    };
  }, []);

  const sortedNumbers = useMemo(() => {
    return [...numbers].sort((a, b) => {
      const orderDiff = (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
      if (orderDiff !== 0) return orderDiff;

      const aName = lang === "da" ? a.nameDa : a.nameEn;
      const bName = lang === "da" ? b.nameDa : b.nameEn;
      return aName.localeCompare(bName, "da");
    });
  }, [numbers, lang]);

  const callNumber = async (phone: string) => {
    await openPhoneNumber(phone).catch(() => false);
  };

  const renderedSources = withPublicContext(
    lang,
    [...CONTACT_CONTEXT, ...TROMBOLYSIS_CONTEXT.filter((source) => source.id === "nnbv-paediatric-stroke")],
    (reference?.sources ?? []).map((source) => ({
      id: source.id,
      title: source.title[lang],
      subtitle: source.subtitle[lang],
      url: source.url?.[lang],
    })),
  );

  return (
    <Background>
      <Screen>
        <ToolPageHeader
          title={t("tool_supportNumbers_title")}
          subtitle={t("tool_supportNumbers_desc")}
        />

        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
          <ToolSurface style={{ paddingHorizontal: 3 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <ToolSectionLabel>{lang === "da" ? "Kontakter" : "Contacts"}</ToolSectionLabel>
              </View>
              {refreshingFromBackend ? (
                <Subtle>{lang === "da" ? "Opdaterer…" : "Updating…"}</Subtle>
              ) : null}
            </View>
            {loading ? (
              <Text style={{ color: theme.colors.mutedText }}>
                {lang === "da" ? "Henter supportnumre…" : "Loading support numbers…"}
              </Text>
            ) : sortedNumbers.length === 0 ? (
              <Text style={{ color: theme.colors.mutedText }}>
                {lang === "da" ? "Ingen supportnumre fundet endnu." : "No support numbers found yet."}
              </Text>
            ) : (
              <View
                style={{
                  flexDirection: isExpanded ? "row" : "column",
                  flexWrap: isExpanded ? "wrap" : "nowrap",
                  columnGap: isExpanded ? 14 : 0,
                }}
              >
                {sortedNumbers.map((item) => {
                  const name = lang === "da" ? item.nameDa : item.nameEn;

                  return (
                    <View
                      key={item.id}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                        paddingVertical: 10,
                        flexBasis: isExpanded ? "48%" : "auto",
                        flexGrow: isExpanded ? 1 : 0,
                        width: isExpanded ? undefined : "100%",
                        minWidth: 0,
                        borderBottomWidth: 1,
                        borderBottomColor: theme.colors.divider,
                      }}
                    >
                      <Text style={{ flex: 1, minWidth: 0, color: theme.colors.text, fontSize: 15, lineHeight: 20, fontWeight: "800" }}>
                        {name}
                      </Text>
                      <View style={{ width: 116 }}>
                        <ToolActionButton
                          tone="call"
                          compact
                          label={item.phone.replace(/^\+45(\d{2})(\d{2})(\d{2})(\d{2})$/, "$1 $2 $3 $4")}
                          accessibilityLabel={`${lang === "da" ? "Ring" : "Call"} ${name}: ${item.phone}`}
                          onPress={() => callNumber(item.phone)}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </ToolSurface>

          <ClinicalDisclosure
            disclaimer={reference?.disclaimer[lang] || (lang === "da"
              ? "Kontrollér numrene i den gældende lokale kontaktliste før opkald."
              : "Check numbers against the current local contact list before calling.")}
            sourcesIntro={reference?.sourcesSub[lang] || (lang === "da"
              ? "De offentlige kilder dækker udvalgte kontakter. Interne numre kræver lokal bekræftelse."
              : "Public sources cover selected contacts. Internal numbers need local confirmation.")}
            sources={renderedSources}
          />
        </ScrollView>
      </Screen>
    </Background>
  );
}
