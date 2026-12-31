import { useEffect, useMemo, useState } from "react";
import {
  ScrollView,
  Text,
  View,
} from "react-native";

import { cardiologySource, cviSource, strokeSource, verifyActiveContact } from "../../src/services/operationalContacts";
import { onClockMinute } from "../../src/lib/onClockMinute";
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

export default function SupportNumbersPage() {
  const { settings } = useSettings();
  const { t } = useT();
  const lang = settings.language === "da" ? "da" : "en";
  const { isExpanded } = useResponsiveLayout();

  const [reference, setReference] = useState<ReferenceDoc | null>(null);
  const [numbers, setNumbers] = useState<SupportNumber[]>([]);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => onClockMinute(() => setRefresh(previous => previous + 1)), []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    getSupportNumbers().then(result => {
      if (active) setNumbers(result);
    }).catch(() => {
      if (active) setNumbers([]);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    let active = true;
    async function loadReferenceData() {
      try {
        const referenceData = await getReference("support_numbers");
        if (!active) return;
        setReference(referenceData);
      } catch (error) {
        console.error("Error loading support reference:", error);
      }
    }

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

  const callNumber = async (item: SupportNumber) => {
    if (verifyActiveContact(item.id, "support:" + item.id, item)) {
      await openPhoneNumber(item.phone).catch(() => false);
    }
  };

  const fallbackSources = [
    {
      id: "support-fallback-1",
      title:
        lang === "da"
          ? "Lokale operative kontaktlister"
          : "Local operational contact lists",
      subtitle:
        lang === "da"
          ? "Telefonnumre skal altid verificeres mod gældende lokale instrukser og officielle kontaktlister."
          : "Phone numbers must always be verified against current local procedures and official contact lists.",
    },
    {
      id: "support-fallback-2",
      title:
        lang === "da"
          ? "Klinisk og operativ verifikation kræves"
          : "Clinical and operational verification required",
      subtitle:
        lang === "da"
          ? "Numre i dette værktøj er vejledende hjælpemidler og skal bruges sammen med gældende retningslinjer og lokal praksis."
          : "Numbers in this tool are advisory aids and must be used together with current guidance and local practice.",
    },
  ];

  const renderedSources: Array<{
    id: string;
    title: string;
    subtitle: string;
    url?: string;
  }> =
    reference?.sources && reference.sources.length > 0
      ? reference.sources.map((source) => ({
          id: source.id,
          title: source.title[lang],
          subtitle: source.subtitle[lang],
          url: (source as any).url?.[lang] ?? (source as any).url ?? undefined,
        }))
      : fallbackSources;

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

            </View>
            <Subtle>{lang === "da"
              ? "Kun aktive numre med dokumenteret kontaktfunktion vises. Følg den lokale kontaktliste for øvrige numre."
              : "Only active lines with a documented role are shown. Use the local directory for other contacts."}</Subtle>
            {loading ? (
              <Text style={{ color: theme.colors.mutedText }}>
                {lang === "da" ? "Henter supportnumre…" : "Loading support numbers…"}
              </Text>
            ) : sortedNumbers.length === 0 ? (
              <Text style={{ color: theme.colors.mutedText }}>
                {lang === "da" ? "Ingen aktuelle numre bekræftet. Brug lokal kontaktliste." : "No current lines confirmed. Use the local directory."}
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
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ color: theme.colors.text, fontSize: 15, lineHeight: 20, fontWeight: "800" }}>{name}</Text>
                        <Text selectable style={{ color: theme.colors.text }}>{item.phone}</Text>
                      </View>
                      <View style={{ width: 116 }}>
                        <ToolActionButton
                          tone="call"
                          compact
                          label={lang === "da" ? "Ring op" : "Call"}
                          accessibilityLabel={`${lang === "da" ? "Ring" : "Call"} ${name}: ${item.phone}`}
                          onPress={() => callNumber(item)}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </ToolSurface>

          <ClinicalDisclosure
            disclaimer={reference?.disclaimer[lang] ??
              "Numrene i dette værktøj er vejledende og skal altid verificeres mod gældende lokale instrukser, officielle kontaktlister og klinisk/operativ vurdering."}
            sourcesIntro={reference?.sourcesSub[lang] ??
              "Kilder og lokale kontaktgrundlag for supportnumre."}
            sources={[
              ...renderedSources,
              { id: "cvi-source", title: "sundhed.dk · CVI", subtitle: "08.01.2025", url: cviSource },
              { id: "cvi-roles", title: "sundhed.dk · CVI", subtitle: "05.2026", url: strokeSource },
              { id: "cardiology-source", title: "sundhed.dk · Kardiologi", subtitle: "05.2024", url: cardiologySource },
            ]}
          />
        </ScrollView>
      </Screen>
    </Background>
  );
}
