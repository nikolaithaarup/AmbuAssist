import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  View,
} from "react-native";

import {
  getHospitalPhoneNumber,
  type HospitalPhoneNumber,
} from "../../src/dev/hospitalNumbers";
import { useT } from "../../src/i18n/useT";
import { openPhoneNumber } from "../../src/services/phoneAction";
import {
  getReference,
  type ReferenceDoc,
} from "../../src/services/referenceService";
import { useSettings } from "../../src/state/settings";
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

import { getThrombolysisDuty } from "../../src/domain/destination/thrombolysisDuty";
import { COPENHAGEN_ZONE } from "../../src/lib/copenhagen";
import { onClockMinute } from "../../src/lib/onClockMinute";
import { strokeSource, verifyActiveContact } from "../../src/services/operationalContacts";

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
  const { t } = useT();
  const { settings } = useSettings();
  const lang = settings.language === "da" ? "da" : "en";

  const [now, setNow] = useState(() => new Date());
  const [lookup, setLookup] = useState<{
    asOf: Date;
    contact: HospitalPhoneNumber | null;
  }>();
  const [reference, setReference] = useState<ReferenceDoc | null>(null);
  useEffect(() => onClockMinute(setNow), []);

  const { hospitalCode, switchAt } = getThrombolysisDuty(now);
  const hospitalLabel = hospitalCode === "RH" ? t("trombolysis_rh") : t("trombolysis_bbh");
  // Every tick, including resume and the 31st → 1st, owns a new lookup.
  const loadingHospitalPhone = lookup?.asOf !== now;
  const hospitalPhone = loadingHospitalPhone ? null : lookup?.contact;
  const currentContact = useRef<HospitalPhoneNumber | null>(null);
  useLayoutEffect(() => {
    currentContact.current = hospitalPhone ?? null;
    return () => { currentContact.current = null; };
  }, [hospitalPhone]);

  useEffect(() => {
    let active = true;
    getHospitalPhoneNumber(hospitalCode, TROMBOLYSE_SPECIALTY_KEY).then(result => {
      if (!active) return;
      const usable = result?.hospitalCode === hospitalCode &&
        (result.specialtyKey === TROMBOLYSE_SPECIALTY_KEY || result.specialtyKey === "main");
      setLookup({ asOf: now, contact: usable ? result : null });
    }).catch(() => {
      if (active) setLookup({ asOf: now, contact: null });
    });
    return () => { active = false; };
  }, [hospitalCode, now]);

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

  const callHospitalNumber = async (contact: HospitalPhoneNumber) => {
    const current = new Date();
    if (currentContact.current !== contact ||
        getThrombolysisDuty(current).switchAt.getTime() !== switchAt.getTime() ||
        !verifyActiveContact(contact.id, hospitalCode + ":" + contact.specialtyKey, contact, current)) {
      setNow(current);
      return;
    }
    await openPhoneNumber(contact.phone).catch(() => false);
  };

  const disclaimerText =
    reference?.disclaimer?.[lang] || t("trombolysis_disclaimer");

  const sourcesSubText =
    reference?.sourcesSub?.[lang] ||
    (lang === "da"
      ? "Kildegrundlag for trombolysevisitation, kontakt og ansvarshospital."
      : "Source basis for thrombolysis destination, contact and responsible hospital.");

  const renderedSources =
    reference?.sources && reference.sources.length > 0
      ? reference.sources.map((source) => ({
          id: source.id ?? source.title?.[lang] ?? source.title?.en,
          title: source.title?.[lang] || source.title?.en || "",
          subtitle: source.subtitle?.[lang] || source.subtitle?.en || "",
          url: source.url?.[lang] || source.url?.en,
        }))
      : [
          {
            id: "trombolysis-clinical-verification",
            title:
              lang === "da"
                ? "Klinisk verifikation kræves"
                : "Clinical verification required",
            subtitle:
              lang === "da"
                ? "Resultater i dette værktøj er vejledende og skal altid verificeres mod gældende lokale instrukser, lægelig konference og klinisk vurdering."
                : "Results in this tool are advisory and must always be verified against current local protocols, medical consultation and clinical judgement.",
            url: undefined,
          },
        ];

  return (
    <Background>
      <Screen>
        <ToolPageHeader title={t("trombolysis_title")} subtitle={lang === "da" ? "Trombolysevagt for voksne · Region Hovedstaden" : "Adult thrombolysis duty · Capital Region"} />

        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
          <ResponsiveColumns>
            <ResponsiveColumn>
              <ToolSurface tone="accent" testID="trombolysis-primary-result">
            <Text accessibilityRole="alert" style={{ color: theme.colors.warn, fontWeight: "800" }}>
              {lang === "da"
                ? "Kun voksenkontakt. Under 18 år og EVT følger særskilte instrukser. Bekræft altid modtagested i gældende præhospital instruks."
                : "Adult contact only. Under 18s and EVT follow separate instructions. Confirm the receiving site in the current prehospital protocol."}
            </Text>
            <ToolSectionLabel>{lang === "da" ? "Vagt ifølge sundhed.dk · maj 2026" : "Duty per sundhed.dk · May 2026"}</ToolSectionLabel>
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
                  <Text selectable style={{ color: theme.colors.text, fontSize: 20, fontWeight: "800" }}>{hospitalPhone.phone}</Text>

                  {hospitalPhone.specialtyKey === "main" && (
                    <Subtle>{t("trombolysis_main_fallback")}</Subtle>
                  )}

                  <ToolActionButton
                    tone="call"
                    label={t("trombolysis_call_btn")}
                    accessibilityLabel={`${t("trombolysis_call_btn")}: ${hospitalLabel}, ${hospitalPhone.phone}`}
                    onPress={() => callHospitalNumber(hospitalPhone)}
                  />
                </>
              ) : (
                <Text style={{ color: theme.colors.mutedText }}>
                  {lang === "da" ? "Aktivt nummer ikke bekræftet. Brug gældende kontaktliste." : "Active line unconfirmed. Use the current directory."}
                </Text>
              )}
            </View>
              </ToolSurface>
            </ResponsiveColumn>

            <ResponsiveColumn>
              <ToolSurface>
            <ToolSectionLabel>{t("trombolysis_info_title")}</ToolSectionLabel>
            <ToolResultRow label={lang === "da" ? "Tid i København" : "Copenhagen time"} value={formatDateTime(now, lang)} />
            <ToolResultRow label={lang === "da" ? "Næste vagtdøgn" : "Next duty period"} value={formatDateTime(switchAt, lang)} />
            <Subtle style={{ lineHeight: 19 }}>{t("trombolysis_rule")}</Subtle>
              </ToolSurface>
            </ResponsiveColumn>
          </ResponsiveColumns>

          <ClinicalDisclosure
            disclaimer={disclaimerText}
            sourcesIntro={sourcesSubText}
            sources={[
              { id: "stroke-duty-may-2026", title: "sundhed.dk · Apopleksi (stroke) og trombolyse (TCI)",
                subtitle: lang === "da" ? "Maj 2026 · Visitationsmeddelelse for praksis" : "May 2026 · Primary care referral notice", url: strokeSource },
              ...renderedSources,
            ]}
          />
        </ScrollView>
      </Screen>
    </Background>
  );
}
