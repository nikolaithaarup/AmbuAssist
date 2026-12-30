import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Language } from "../../../state/settings";
import { ToolSectionLabel, ToolSurface } from "../../../ui/ToolSurface";
import { theme } from "../../../ui/theme";
import type { Translate } from "../types";
import { fmtSmartDose } from "../utils/formatting";

export function ResultCard({ t, result, lang }: {
  t: Translate;
  lang: Language;
  result: {
    estimated: boolean;
    invalidWeight: boolean;
    weightKg: number;
    joules: number;
    jPerKg: number;
    joulesCapped: boolean;
  };
}) {
  const [verified, setVerified] = useState(false);
  const hasWeight = Number.isFinite(result.weightKg) && result.weightKg > 0;
  const da = lang === "da";
  const needsCheck = hasWeight && (result.estimated || result.joulesCapped);
  const showEnergy = hasWeight && (!needsCheck || verified) && Number.isFinite(result.joules);
  return (
    <ToolSurface tone="accent" testID="weight-joule-result" style={{ gap: 9 }}>
      <ToolSectionLabel>{da ? "Beregning · initial defibrillering" : "Calculation · initial defibrillation"}</ToolSectionLabel>
      {result.invalidWeight ? (
        <Text accessibilityRole="alert" style={{ color: theme.colors.warn, fontWeight: "800" }}>
          {da ? "Ugyldig vægt. Angiv et positivt tal i kg. Aldersestimat er blokeret." : "Invalid weight. Enter a positive number in kg. Age estimate blocked."}
        </Text>
      ) : hasWeight ? (
        <>
          <Text style={{ color: result.estimated ? theme.colors.warn : theme.colors.text, fontWeight: "800" }}>
            {result.estimated ? t("wjd_estWeight") : (da ? "Målt vægt" : "Measured weight")} · {fmtSmartDose(result.weightKg)} kg
          </Text>
          {result.estimated && <Text style={{ color: theme.colors.warn, fontSize: 13 }}>
            {da ? "Alder × 2 + 8 (1–12 år). Brug målt vægt, hvis den findes." : "Age × 2 + 8 (1–12 years). Use measured weight if available."}
          </Text>}
          <Text style={{ color: theme.colors.mutedText, fontSize: 13 }}>
            {fmtSmartDose(result.jPerKg)} J/kg · {da ? "Maks. 120 J i appen. Kontrollér apparat og lokal instruks." : "App limit 120 J. Check device and local protocol."}
          </Text>
          {needsCheck && (
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: verified }} testID="wjd-energy-check"
              onPress={() => setVerified((current) => !current)} style={{ minHeight: 44, justifyContent: "center" }}>
              <Text style={{ color: theme.colors.accentMuted, fontWeight: "700" }}>
                {verified ? "☑ " : "☐ "}{da ? "Vægtgrundlag og energigrænse kontrolleret" : "Weight basis and energy limit checked"}
              </Text>
            </Pressable>
          )}
          {showEnergy && <View>
            <Text style={{ color: theme.colors.text, fontWeight: "900", fontSize: 30, lineHeight: 36 }}>
              {fmtSmartDose(result.joules)} J
            </Text>
            {result.joulesCapped && <Text style={{ color: theme.colors.warn, fontWeight: "800" }}>{t("wjd_capped120")}</Text>}
          </View>}
        </>
      ) : (
        <Text style={{ color: theme.colors.mutedText, fontSize: 13 }}>
          {da ? "Angiv målt vægt eller alder fra 1 til 12 år." : "Enter measured weight or age from 1 to 12 years."}
        </Text>
      )}
    </ToolSurface>
  );
}
