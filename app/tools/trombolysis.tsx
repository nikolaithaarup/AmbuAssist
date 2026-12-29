import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  View,
} from "react-native";

import { describeCopies, withPublicContext } from "../../src/data/regionalSources";
import { TROMBOLYSIS_CONTEXT, TROMBOLYSIS_COPIES } from "../../src/data/trombolysisSources";
import {
  getHospitalPhoneNumber,
  type HospitalPhoneNumber,
} from "../../src/dev/hospitalNumbers";
import { getThrombolysisDuty } from "../../src/domain/destination/thrombolysisDuty";
import { useT } from "../../src/i18n/useT";
import { COPENHAGEN_ZONE } from "../../src/lib/copenhagen";
import { onClockMinute } from "../../src/lib/onClockMinute";
import { openPhoneNumber } from "../../src/services/phoneAction";
import {
  getReference,
  type ReferenceDoc,
} from "../../src/services/referenceService";
import { Background } from "../../src/ui/Background";
import { ClinicalDisclosure } from "../../src/ui/ClinicalDisclosure";
import {
  ResponsiveColumn,
  ResponsiveColumns,
  Screen,
  Subtle,
} from "../../src/ui/Ui";
import {
  ToolActionButton,
  ToolPageHeader,
  ToolResultRow,
  ToolSectionLabel,
  ToolSurface,
} from "../../src/ui/ToolSurface";
import { theme } from "../../src/ui/theme";

const TROMBOLYSE_SPECIALTY_KEY = "trombolyse" as const;

function formatDateTime(date: Date, lang: "da" | "en") {
  const locale = lang === "da" ? "da-DK" : "en-GB";

  return new Intl.DateTimeFormat(locale, {
    timeZone: COPENHAGEN_ZONE,
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default function TrombolysisPage() {
  const { t, lang } = useT();
  const [now, setNow] = useState(() => new Date());
  const [lookup, setLookup] = useState<{
    code: string;
    contact: HospitalPhoneNumber | null;
  }>();
  const [reference, setReference] = useState<ReferenceDoc | null>(null);

  useEffect(() => onClockMinute(setNow), []);

  const { hospitalCode, switchAt } = getThrombolysisDuty(now);
  const hospitalLabel = hospitalCode === "RH" ? t("trombolysis_rh") : t("trombolysis_bbh");
  // Hide the previous contact in the very render that changes the hospital.
  const loadingHospitalPhone = lookup?.code !== hospitalCode;
  const hospitalPhone = loadingHospitalPhone ? null : lookup?.contact;
  const minute = Math.floor(now.getTime() / 60_000);

  useEffect(() => {
    let active = true;

    async function loadPhone() {
      try {
        const result = await getHospitalPhoneNumber(hospitalCode, TROMBOLYSE_SPECIALTY_KEY);
        if (!active) return;
        // The general directory may return an unrelated specialty as a last resort.
        const usable = result?.hospitalCode === hospitalCode &&
          (result.specialtyKey === TROMBOLYSE_SPECIALTY_KEY || result.specialtyKey === "main");
        setLookup({ code: hospitalCode, contact: usable ? result : null });
      } catch {
        if (active) setLookup({ code: hospitalCode, contact: null });
      }
    }

    loadPhone();
    return () => {
      active = false;
    };
  }, [hospitalCode, minute]);

  useEffect(() => {
    let active = true;

    async function loadReference() {
      try {
        const result = await getReference("trombolysis");
        if (!active) return;
        setReference(result);
      } catch (error) {
        console.error("Error loading trombolysis reference:", error);
        if (!active) return;
        setReference(null);
      }
    }

    loadReference();

    return () => {
      active = false;
    };
  }, []);

  const callHospitalNumber = async (phone: string) => {
    // Suspended tabs may receive a tap before their timer has run. Refresh and
    // require a new tap rather than silently dial another hospital.
    const current = new Date();
    if (getThrombolysisDuty(current).hospitalCode !== hospitalCode) {
      setNow(current);
      return;
    }
    await openPhoneNumber(phone).catch(() => false);
  };

  const disclaimerText =
    reference?.disclaimer?.[lang] || t("trombolysis_disclaimer");

  const sourcesSubText =
    reference?.sourcesSub?.[lang] ||
    (lang === "da"
      ? "Kildegrundlag for trombolysevisitation, kontakt og ansvarshospital."
      : "Source basis for thrombolysis destination, contact and responsible hospital.");

  const sources = withPublicContext(
    lang,
    TROMBOLYSIS_CONTEXT,
    describeCopies(lang, TROMBOLYSIS_COPIES, reference?.sources),
  );

  return (
    <Background>
      <Screen>
        <ToolPageHeader title={t("trombolysis_title")} subtitle={t("trombolysis_sub")} />

        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
          <ResponsiveColumns>
            <ResponsiveColumn>
              <ToolSurface tone="accent" testID="trombolysis-primary-result">
                <ToolSectionLabel>{t("trombolysis_responsible")}</ToolSectionLabel>
                <Text style={{ color: theme.colors.text, fontWeight: "900", fontSize: 27, lineHeight: 33 }}>
                  {hospitalLabel}
                </Text>
                <View style={{ gap: 10 }}>
                  {loadingHospitalPhone ? (
                    <View style={{ minHeight: 58, alignItems: "center", justifyContent: "center", gap: 7 }}>
                      <ActivityIndicator />
                      <Subtle>
                        {t("trombolysis_loading_number")}
                      </Subtle>
                    </View>
                  ) : hospitalPhone ? (
                    <>
                      <ToolResultRow label={t("trombolysis_number_label")} value={hospitalPhone.phone} prominent />

                      {hospitalPhone.specialtyKey === "main" && (
                        <Subtle>{t("trombolysis_main_fallback")}</Subtle>
                      )}

                      <ToolActionButton
                        tone="call"
                        label={t("trombolysis_call_btn")}
                        accessibilityLabel={`${t("trombolysis_call_btn")}: ${hospitalLabel}, ${hospitalPhone.phone}`}
                        onPress={() => callHospitalNumber(hospitalPhone.phone)}
                      />
                    </>
                  ) : (
                    <Text style={{ color: theme.colors.mutedText }}>
                      {t("trombolysis_number_not_found")}
                    </Text>
                  )}
                </View>
              </ToolSurface>
            </ResponsiveColumn>

            <ResponsiveColumn>
              <ToolSurface>
                <ToolSectionLabel>{t("trombolysis_info_title")}</ToolSectionLabel>
                <ToolResultRow label={t("trombolysis_current_time")} value={formatDateTime(now, lang)} />
                <ToolResultRow label={t("trombolysis_next_switch")} value={formatDateTime(switchAt, lang)} />
                <Subtle style={{ lineHeight: 19 }}>{t("trombolysis_rule")}</Subtle>
              </ToolSurface>
            </ResponsiveColumn>
          </ResponsiveColumns>

          <ClinicalDisclosure
            disclaimer={disclaimerText}
            sourcesIntro={sourcesSubText}
            sources={sources}
          />
        </ScrollView>
      </Screen>
    </Background>
  );
}
