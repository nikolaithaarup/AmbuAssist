import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import {
  calculateNews2,
  readObservation,
  type Observation,
  type Avpu,
  type SpO2Scale,
} from "../../../src/domain/news2/scoring";
import { useT } from "../../../src/i18n/useT";
import {
  getReference,
  type ReferenceDoc,
} from "../../../src/services/referenceService";
import { useSettings } from "../../../src/state/settings";
import { Background } from "../../../src/ui/Background";
import { ClinicalDisclosure } from "../../../src/ui/ClinicalDisclosure";
import { hapticReset } from "../../../src/ui/haptics";
import {
  ToolActionButton,
  ToolPageHeader,
  ToolSectionLabel,
  ToolSurface,
} from "../../../src/ui/ToolSurface";
import {
  Input,
  ResponsiveColumn,
  ResponsiveColumns,
  Screen,
  Subtle,
} from "../../../src/ui/Ui";
import { theme } from "../../../src/ui/theme";
import { useSuccessHaptic } from "../../../src/ui/useSuccessHaptic";

function SegmentButton({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        minWidth: 44,
        minHeight: 44,
        flexGrow: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: selected ? theme.colors.accent : theme.colors.cardBorder,
        backgroundColor: selected
          ? theme.colors.accentSurface
          : "rgba(0,0,0,0.10)",
        opacity: pressed ? 0.72 : 1,
      })}
    >
      <Text
        style={{
          color: theme.colors.text,
          fontWeight: "900",
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function VitalInput({
  observation,
  label,
  value,
  placeholder,
  points,
  onChangeText,
}: {
  label: string;
  value: string | null;
  observation: Observation;
  placeholder: string;
  points: number | null;
  onChangeText: (value: string | null) => void;
}) {
  const { t } = useT();
  const unavailable = observation.status === "unobtainable";
  const invalid = observation.status === "invalid";
  return (
    <View style={{ flexGrow: 1, flexBasis: "46%", minWidth: 118, gap: 4 }}>
      <View
        style={{
          minHeight: 25,
          flexDirection: "row",
          alignItems: "center",
          gap: 7,
        }}
      >
        <Text
          style={{
            flex: 1,
            color: theme.colors.text,
            fontSize: 13,
            fontWeight: "800",
          }}
        >
          {label}
        </Text>
        <View
          style={{
            minWidth: 25,
            height: 25,
            borderRadius: 8,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor:
              (points ?? 0) > 0
                ? "rgba(221,189,98,0.18)"
                : "rgba(255,255,255,0.05)",
          }}
        >
          <Text
            style={{
              color:
                (points ?? 0) > 0 ? theme.colors.warn : theme.colors.mutedText,
              fontSize: 12,
              fontWeight: "900",
            }}
          >
            {points ?? "–"}
          </Text>
        </View>
      </View>
      <Input
        accessibilityLabel={label}
        value={value ?? ""}
        onChangeText={onChangeText}
        placeholder={unavailable ? "—" : placeholder}
        keyboardType="decimal-pad"
        selectTextOnFocus
        style={{
          flex: 0,
          width: "100%",
          minHeight: 44,
          textAlign: "center",
          fontSize: 18,
          fontWeight: "800",
        }}
      />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={label + " · " + t("news2_unavailable")}
        accessibilityState={{ checked: unavailable }}
        onPress={() => onChangeText(unavailable ? "" : null)}
        style={{ minHeight: 44, justifyContent: "center" }}
      >
        <Text
          style={{
            fontWeight: "700",
            color: unavailable ? theme.colors.warn : theme.colors.mutedText,
          }}
        >
          {unavailable ? "☑" : "☐"} {t("news2_unavailable")}
        </Text>
      </Pressable>
      {invalid && (
        <Text style={{ color: theme.colors.warn }}>{t("news2_invalid")}</Text>
      )}
    </View>
  );
}

export default function NEWS2() {
  const { t } = useT();
  const { settings } = useSettings();
  const lang = settings.language === "da" ? "da" : "en";
  const [reference, setReference] = useState<ReferenceDoc | null>(null);
  const [rr, setRr] = useState<string | null>("");
  const [spo2, setSpo2] = useState<string | null>("");
  const [sbp, setSbp] = useState<string | null>("");
  const [hr, setHr] = useState<string | null>("");
  const [temp, setTemp] = useState<string | null>("");
  const [onO2, setOnO2] = useState<boolean | null>(null);
  const [scale, setScale] = useState<SpO2Scale>(1);
  const [avpu, setAvpu] = useState<Avpu | null>(null);

  useEffect(() => {
    let active = true;
    async function loadReference() {
      const data = await getReference("news2");
      if (active) setReference(data);
    }
    void loadReference();
    return () => {
      active = false;
    };
  }, []);

  const computed = useMemo(() => {
    const observations = {
      rr: readObservation("rr", rr),
      spo2: readObservation("spo2", spo2),
      sbp: readObservation("sbp", sbp),
      hr: readObservation("hr", hr),
      temp: readObservation("temp", temp),
    };
    const scores = calculateNews2({
      rr: observations.rr.value ?? NaN,
      spo2: observations.spo2.value ?? NaN,
      sbp: observations.sbp.value ?? NaN,
      hr: observations.hr.value ?? NaN,
      temp: observations.temp.value ?? NaN,
      onO2,
      scale,
      avpu,
    });
    const fields = Object.values(observations);
    return {
      ...scores,
      observations,
      filledCount:
        fields.filter((o) => o.status === "assessed").length +
        Number(onO2 !== null) +
        Number(avpu !== null),
      invalid: fields.some((o) => o.status === "invalid"),
      unavailable: fields.some((o) => o.status === "unobtainable"),
    };
  }, [rr, spo2, sbp, hr, temp, onO2, scale, avpu]);


  useSuccessHaptic(computed.total !== null);

  function reset() {
    hapticReset();
    setRr("");
    setSpo2("");
    setSbp("");
    setHr("");
    setTemp("");
    setOnO2(null);
    setScale(1);
    setAvpu(null);
  }

  return (
    <Background>
      <Screen>
        <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
          <ToolPageHeader title={t("news2_title")} subtitle={t("news2_sub")} />

          <ResponsiveColumns>
            <ResponsiveColumn>
              <ToolSurface
                style={{ padding: 12, gap: 8 }}
                tone={
                  (computed.total ?? 0) >= 7 || computed.anyThree
                    ? "danger"
                    : computed.total === null || computed.total >= 5
                      ? "warning"
                      : "accent"
                }
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "flex-end",
                    gap: 12,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <ToolSectionLabel>{t("result")}</ToolSectionLabel>
                    <Text testID="news2-arithmetic-total"
                      style={{
                        color: theme.colors.text,
                        fontSize: 34,
                        lineHeight: 40,
                        fontWeight: "900",
                      }}
                    >
                      NEWS2: {computed.total ?? "—"}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: theme.colors.mutedText,
                      fontSize: 12,
                      fontWeight: "800",
                    }}
                  >
                    {computed.filledCount}/7
                  </Text>
                </View>
                <Text
                  style={{
                    color: theme.colors.text,
                    fontSize: 14,
                    lineHeight: 20,
                  }}
                >
                  {computed.total === null ? t("news2_incomplete") : (lang === "da" ? "Matematisk NEWS2-score. Lokal respons er ikke verificeret; brug gældende godkendt instruks." : "Mathematical NEWS2 score. Local response is not verified; follow the current approved instruction.")}
                </Text>
                {computed.invalid && (
                  <Text style={{ color: theme.colors.warn }}>
                    {t("news2_invalid")}
                  </Text>
                )}
                {computed.unavailable && (
                  <Text style={{ color: theme.colors.warn }}>
                    {t("news2_unavailable")}
                  </Text>
                )}
                {computed.anyThree && (
                  <Text style={{ color: theme.colors.warn, fontWeight: "800" }}>
                    {lang === "da" ? "Enkelt-parameter: 3 point registreret." : "Single parameter: 3 points recorded."}
                  </Text>
                )}
                <Text
                  style={{
                    color: theme.colors.mutedText,
                    fontSize: 12,
                    lineHeight: 17,
                  }}
                >
                  RR {computed.pRR ?? "–"} · SpO₂ {computed.spo2Points ?? "–"} ·
                  O₂ {computed.o2Points ?? "–"} · SBP {computed.pSBP ?? "–"} ·
                  HR {computed.pHR ?? "–"} · CNS {computed.pC ?? "–"} · Temp{" "}
                  {computed.pT ?? "–"}
                </Text>
              </ToolSurface>

              <ToolSurface style={{ padding: 12, gap: 8 }}>
                <ToolSectionLabel>{t("news2_scale")}</ToolSectionLabel>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <SegmentButton
                    label={t("news2_scale1")}
                    selected={scale === 1}
                    onPress={() => setScale(1)}
                  />
                  <SegmentButton
                    label={t("news2_scale2")}
                    selected={scale === 2}
                    onPress={() => setScale(2)}
                  />
                </View>
                <Subtle>{t("news2_eligibility")}</Subtle>
                <ToolSectionLabel>{t("news2_o2")}</ToolSectionLabel>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <SegmentButton
                    label={t("no")}
                    selected={onO2 === false}
                    onPress={() => setOnO2(false)}
                  />
                  <SegmentButton
                    label={t("yes")}
                    selected={onO2 === true}
                    onPress={() => setOnO2(true)}
                  />
                </View>
                <ToolSectionLabel>{t("news2_consciousness")}</ToolSectionLabel>
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}
                >
                  {(["A", "C", "V", "P", "U"] as const).map((value) => (
                    <SegmentButton
                      key={value}
                      label={value}
                      selected={avpu === value}
                      onPress={() => setAvpu(value)}
                    />
                  ))}
                </View>
                <Subtle>{t("news2_acvpu")}</Subtle>
              </ToolSurface>
            </ResponsiveColumn>

            <ResponsiveColumn>
              <ToolSurface style={{ padding: 12, gap: 8 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <ToolSectionLabel>
                    {t("tool_filled")} {computed.filledCount}/7
                  </ToolSectionLabel>
                  <Text
                    style={{
                      marginLeft: "auto",
                      color: theme.colors.mutedText,
                      fontSize: 11,
                    }}
                  >
                    {t("news2_points")}
                  </Text>
                </View>
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}
                >
                  <VitalInput
                    label={t("news2_rr")}
                    value={rr}
                    observation={computed.observations.rr}
                    onChangeText={setRr}
                    placeholder={t("news2_rr_placeholder")}
                    points={computed.pRR}
                  />
                  <VitalInput
                    label={t("news2_spo2")}
                    value={spo2}
                    observation={computed.observations.spo2}
                    onChangeText={setSpo2}
                    placeholder={t("news2_spo2_placeholder")}
                    points={computed.spo2Points}
                  />
                  <VitalInput
                    label={t("news2_sbp")}
                    value={sbp}
                    observation={computed.observations.sbp}
                    onChangeText={setSbp}
                    placeholder={t("news2_sbp_placeholder")}
                    points={computed.pSBP}
                  />
                  <VitalInput
                    label={t("news2_hr")}
                    value={hr}
                    observation={computed.observations.hr}
                    onChangeText={setHr}
                    placeholder={t("news2_hr_placeholder")}
                    points={computed.pHR}
                  />
                  <VitalInput
                    label={t("news2_temp")}
                    value={temp}
                    observation={computed.observations.temp}
                    onChangeText={setTemp}
                    placeholder={t("news2_temp_placeholder")}
                    points={computed.pT}
                  />
                </View>
                <Subtle>{lang === "da" ? "Scoren kan ikke alene afgøre klinisk respons." : "The score cannot determine clinical response on its own."}</Subtle>
                <ToolActionButton
                  label={t("reset")}
                  tone="secondary"
                  onPress={reset}
                />
              </ToolSurface>
            </ResponsiveColumn>
          </ResponsiveColumns>

          <ClinicalDisclosure
            disclaimer={reference?.disclaimer[lang] ?? ""}
            sourcesIntro={reference?.sourcesSub[lang] ?? ""}
            sources={[
              {
                id: "rcp-chart-2022",
                title: "RCP · NEWS2 · 12/2022",
                url: "https://www.rcp.ac.uk/media/eczf5mvm/news2-chart-3_news-observation-chart_2022_0_0.pdf",
              },
              ...(reference?.sources ?? []).map((source) => ({
                id: source.id,
                title: source.title[lang],
                subtitle: source.subtitle[lang],
                url: source.url?.[lang],
              })),
            ]}
          />
        </ScrollView>
      </Screen>
    </Background>
  );
}
