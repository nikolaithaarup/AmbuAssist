import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Language, MedConfig } from "../../../state/settings";
import { ToolSectionLabel, ToolSurface } from "../../../ui/ToolSurface";
import { theme } from "../../../ui/theme";
import { useDoseCalculation } from "../hooks/useDoseCalculation";
import type { Translate } from "../types";
import { fmtSmartDose, fmtSmartMl, unitLabel } from "../utils/formatting";

const caution = { color: theme.colors.warn, fontSize: 13 };
const detail = { color: theme.colors.mutedText, fontSize: 13 };

function MedicationRow({ med, lang, t, weightKg }: {
  med: MedConfig; lang: Language; t: Translate; weightKg: number;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const { hold, result } = useDoseCalculation(weightKg, med, lang, confirmed);
  const da = lang === "da";
  const label = unitLabel(med.doseUnit, lang);
  const strength = med.concentration !== undefined && med.concUnit
    ? `${fmtSmartDose(med.concentration)} ${unitLabel(med.concUnit, lang)}/mL`
    : (da ? "Styrke mangler · ingen mL" : "No strength · no mL");
  const limit = med.maxDose === undefined
    ? (da ? "Ingen maks. angivet" : "No limit configured")
    : `${da ? "Maks." : "Max"} ${fmtSmartDose(med.maxDose)} ${label}`;
  return (
    <View testID={`wjd-row-${med.id}`} style={{ borderTopWidth: 1, borderTopColor: theme.colors.divider, paddingTop: 9, gap: 5 }}>
      <Text style={{ color: theme.colors.text, fontWeight: "800", fontSize: 15 }}>{med.name}</Text>
      {hold ? (
        <Text style={caution}>{da ? "Beregning spærret. " : "Calculation on hold. "}{hold}</Text>
      ) : (
        <>
          <Text style={detail}>{fmtSmartDose(med.dosePerKg)} {label}/kg · {limit} · {strength}</Text>
          <Text style={caution}>
            {med.id === "adrenaline_iv"
              ? (da ? "Kun hjertestop før pubertet, IV. Kun paramediciner eller anæstesisygeplejerske efter konference og ordination fra AMK-læge." : "Only prepubertal cardiac arrest, IV. Paramedics or nurse anaesthetists only, after AMK physician consultation and order.")
              : (da ? "Egen opsætning. Ingen klinisk validering." : "Custom settings. No clinical validation.")}
          </Text>
          <Pressable
            testID={`wjd-check-${med.id}`}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: confirmed }}
            onPress={() => setConfirmed((value) => !value)}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={{ fontSize: 14, fontWeight: "700", color: theme.colors.accentMuted }}>
              {confirmed ? "☑ " : "☐ "}
              {med.maxDose === undefined && (da ? "Ingen maks. gælder. " : "No limit applies. ")}
              {da
                ? "Jeg har kontrolleret ordination, vægt, dosis, grænser og evt. styrke mod instruks og præparat"
                : "I checked order, weight, dose, limits and any strength against the protocol and product"}
            </Text>
          </Pressable>
          {result && (Number.isFinite(result.finalDoseDisplay) ? (
            <View testID={`wjd-result-${med.id}`} style={{ gap: 4 }}>
              <Text style={{ color: theme.colors.text, fontWeight: "900", fontSize: 17 }}>
                {fmtSmartDose(result.finalDoseDisplay)} {label}
                {Number.isFinite(result.ml) && ` · ${fmtSmartMl(result.ml)} mL`}
              </Text>
              {result.capped && <Text style={caution}>{t("wjd_cappedMax")} {fmtSmartDose(result.finalDoseDisplay)} {label}</Text>}
            </View>
          ) : <Text style={caution}>{da ? "Ugyldig beregning" : "Invalid calculation"}</Text>)}
        </>
      )}
    </View>
  );
}

export function DoseCalculatorCard({ t, lang, meds, weightKg, estimated, invalidWeight }: {
  t: Translate; lang: Language; meds: MedConfig[]; weightKg: number; estimated: boolean; invalidWeight: boolean;
}) {
  const enabled = meds.filter((med) => med.enabled === true);
  const da = lang === "da";
  return (
    <ToolSurface testID="wjd-compact-doses" style={{ gap: 10 }}>
      <ToolSectionLabel>{t("wjd_doses")}</ToolSectionLabel>
      {invalidWeight ? (
        <Text style={caution}>{da ? "Ret vægten for at beregne doser." : "Correct the weight to calculate doses."}</Text>
      ) : !Number.isFinite(weightKg) || weightKg <= 0 ? (
        <Text style={detail}>{da ? "Angiv alder eller vægt." : "Enter age or weight."}</Text>
      ) : enabled.length === 0 ? (
        <Text style={detail}>{t("wjd_noMeds")}</Text>
      ) : (
        <>
          <Text style={caution}>
            {estimated ? t("wjd_estWeight") : (da ? "Målt vægt" : "Measured weight")} · {fmtSmartDose(weightKg)} kg
            {da ? " · Kun regnestøtte. Kontrollér tidligere doser." : " · Arithmetic only. Check previous doses."}
          </Text>
          {enabled.map((med) => (
            <MedicationRow key={JSON.stringify(med)} med={med} lang={lang} t={t} weightKg={weightKg} />
          ))}
        </>
      )}
    </ToolSurface>
  );
}
