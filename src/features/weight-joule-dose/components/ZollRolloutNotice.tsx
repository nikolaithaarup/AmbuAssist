import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Card } from "../../../ui/Ui";
import { theme } from "../../../ui/theme";
import { canShowZollNotice, zollRolloutPhase, type ZollRolloutPhase } from "../zollRollout";

const STORAGE_KEY = "ambuassist.wjd.zoll-rollout-2027.notice-count.v1";
// Serialise reads/writes across rapid navigation and React development remounts.
// The runtime counter also prevents repeat notices if persistence fails.
let queue: Promise<void> = Promise.resolve();
let runtimeCount = 0;

export function ZollRolloutNotice({ language }: { language: "da" | "en" }) {
  const [phase, setPhase] = useState<ZollRolloutPhase>(() => zollRolloutPhase(Date.now()));
  const [visible, setVisible] = useState(false);
  const da = language === "da";

  useFocusEffect(useCallback(() => {
    let active = true;
    const updatePhase = () => {
      const current = zollRolloutPhase(Date.now());
      setPhase(current);
      if (current !== "upcoming") setVisible(false);
    };
    updatePhase();
    setVisible(false);
    const interval = setInterval(updatePhase, 60_000);

    if (zollRolloutPhase(Date.now()) === "upcoming") {
      queue = queue.then(async () => {
        if (!active) return;
        try {
          const stored = await AsyncStorage.getItem(STORAGE_KEY);
          if (!active || !canShowZollNotice(Date.now(), stored)) return;
          const count = Math.max(runtimeCount, stored === null ? 0 : Number(stored));
          if (!canShowZollNotice(Date.now(), String(count))) return;
          runtimeCount = count + 1;
          setVisible(true);
          await AsyncStorage.setItem(STORAGE_KEY, String(runtimeCount));
        } catch {
          // A storage error must never prevent access to the calculator.
        }
      });
    }
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []));

  if (phase === "hidden" || (phase === "upcoming" && !visible)) return null;

  if (phase !== "upcoming") {
    return (
      <Card testID="zoll-rollout-reference" style={{ gap: 5, padding: 12 }}>
        <Text style={{ color: theme.colors.headingAccent, fontWeight: "800", fontSize: 14 }}>
          {da ? "ZOLL X Series · Region Hovedstaden" : "ZOLL X Series · Capital Region"}
        </Text>
        <Text style={{ color: theme.colors.text, fontSize: 13, lineHeight: 19 }}>
          {da
            ? "Ny standardindstilling efter apparatopdatering: 150 J ved første stød, derefter automatisk eskalerende energi."
            : "New default after device update: 150 J for the first shock, then automatically escalating energy."}
        </Text>
        <Text style={{ color: theme.colors.mutedText, fontSize: 12, lineHeight: 18 }}>
          {phase === "rollout"
            ? (da ? "Apparaterne opdateres løbende 11.–17. januar. Kontrollér apparatets indstillinger." : "Devices are being updated 11–17 January. Check the device settings.")
            : (da ? "Udrulningen var planlagt afsluttet 17. januar 2027. Kontrollér apparatets indstillinger." : "Rollout was scheduled to finish 17 January 2027. Check the device settings.")}
          {" "}{da ? "Følg gældende instrukser. Dette er ikke en ændring af den pædiatriske beregning." : "Follow current local instructions. This is not a change to the paediatric calculation."}
        </Text>
        <Text style={{ color: theme.colors.mutedText, fontSize: 11 }}>{da ? "Kilde: KvalitetsNYT, december 2026." : "Source: KvalitetsNYT, December 2026."}</Text>
      </Card>
    );
  }

  return (
    <Card testID="zoll-rollout-announcement" style={{ gap: 9, padding: 14, borderColor: theme.colors.warn }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: theme.colors.headingAccent, fontSize: 12, fontWeight: "700" }}>
            {da ? "FAGLIG OPDATERING · UGE 2" : "CLINICAL UPDATE · WEEK 2"}
          </Text>
          <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: 18, fontWeight: "800" }}>
            {da ? "Nye defibrilleringsindstillinger" : "New defibrillator settings"}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={da ? "Luk information" : "Dismiss notice"}
          onPress={() => setVisible(false)}
          style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={{ color: theme.colors.mutedText, fontSize: 25 }}>×</Text>
        </Pressable>
      </View>
      <Text style={{ color: theme.colors.text, fontSize: 14, lineHeight: 20 }}>
        {da
          ? "I uge 2 (11.–17. januar 2027) opdateres ZOLL X Series i Region Hovedstaden jf. ERC 2025."
          : "In week 2 (11–17 January 2027), ZOLL X Series devices in the Capital Region will be updated in line with ERC 2025."}
      </Text>
      <Text style={{ color: theme.colors.headingAccent, fontWeight: "900", fontSize: 23 }}>150 J</Text>
      <Text style={{ color: theme.colors.text, fontSize: 14, lineHeight: 20 }}>
        {da
          ? "Første stød efter apparatopdatering, derefter automatisk eskalerende energi. Opdateringen sker løbende. Følg gældende instrukser og apparatets indstillinger."
          : "First shock after the device update, then automatically escalating energy. Updates are gradual. Follow current local instructions and device settings."}
      </Text>
      <Text style={{ color: theme.colors.mutedText, fontSize: 12, lineHeight: 18 }}>
        {da ? "Den pædiatriske beregning ændres ikke af denne information. Kilde: KvalitetsNYT, december 2026." : "This notice does not change the paediatric calculation. Source: KvalitetsNYT, December 2026."}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => setVisible(false)}
        style={{ minHeight: 44, borderRadius: theme.radii.control, backgroundColor: theme.colors.accent, justifyContent: "center", alignItems: "center" }}
      >
        <Text style={{ color: theme.colors.onAccent, fontWeight: "800", fontSize: 14 }}>{da ? "Forstået" : "Understood"}</Text>
      </Pressable>
    </Card>
  );
}
