import { useState } from "react";
import { ScrollView, Text } from "react-native";
import { useT } from "../../i18n/useT";
import { useSettings } from "../../state/settings";
import { Background } from "../../ui/Background";
import { ClinicalDisclosure } from "../../ui/ClinicalDisclosure";
import { ResponsiveColumn, ResponsiveColumns, Screen, Subtle } from "../../ui/Ui";
import { theme } from "../../ui/theme";
import { DoseCalculatorCard } from "./components/DoseCalculatorCard";
import { Header } from "./components/Header";
import { MedicationSettings } from "./components/MedicationSettings";
import { ResultCard } from "./components/ResultCard";
import { WeightCalculatorCard } from "./components/WeightCalculatorCard";
import { useJouleCalculation } from "./hooks/useJouleCalculation";
import { useWeightCalculation } from "./hooks/useWeightCalculation";

// Pin source identity and dates to the specific copies inspected. A remote
// reference update must not silently change the scope or remove a hold.
const instructions = [
  ["Adrenalin", "Adrenaline", "18", "2025-09-24", "2027-09-24", "16c6SlduR87W5q6HYHIeDN5YHq_66QeI1"],
  ["Amiodaron", "Amiodarone", "14", "2025-10-02", "2027-10-02", "1XRcxE4FfTeQi-GhOVi-AnuMfSOMeBpve"],
  ["Fentanyl", "Fentanyl", "16", "2026-01-06", "2029-01-05", "1nOvdom_I7opEDVIJNyBIlOFekYNTBrve"],
  ["Heparin", "Heparin", "9", "2022-05-12", "2024-05-10", "11oxmBDzYN_dMW1QNT2FM8Hp63pnTSH2W"],
  ["S-ketamin", "S-ketamine", "2", "2024-10-01", "2026-10-01", "1qs-4YA5GqsrKTkKI2alWHGTk_4O4dH5W"],
] as const;

export function WeightJouleDoseScreen() {
  const { settings, isReady, storageStatus } = useSettings();
  const { t } = useT();
  const [showSettings, setShowSettings] = useState(false);
  const [ageYears, setAge] = useState("");
  const [weightKgOverride, setWeight] = useState("");

  const weight = useWeightCalculation(ageYears, weightKgOverride, settings);
  const energy = useJouleCalculation(weight.weightKg);
  const lang = settings.language;
  const da = lang === "da";
  // A changed input, including a change between measured and estimated, must
  // invalidate energy, dose and concentration confirmations synchronously.
  const [inputKey, setInputKey] = useState(0);
  const setAgeYears = (value: string) => {
    setAge(value);
    setInputKey((key) => key + 1);
  };
  const setWeightKgOverride = (value: string) => {
    setWeight(value);
    setInputKey((key) => key + 1);
  };

  if (!isReady) {
    return <Background><Screen><Subtle>{t("loading")}</Subtle></Screen></Background>;
  }
  if (showSettings && storageStatus !== "unreadable") {
    return <Background><Screen><MedicationSettings t={t} close={() => setShowSettings(false)} /></Screen></Background>;
  }

  return (
    <Background>
      <Screen>
        {storageStatus !== "unreadable" && (
          <Header title={t("wjd_title")} rightLabel={t("wjd_openSettings")} onRightPress={() => setShowSettings(true)} />
        )}
        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {storageStatus === "unsaved" && (
            <Text accessibilityRole="alert" style={{ color: theme.colors.warn }}>
              {da ? "Indstillinger ikke gemt. Ændringer gælder kun i denne session." : "Settings not saved. Changes apply only to this session."}
            </Text>
          )}
          <ResponsiveColumns>
            <ResponsiveColumn>
              <WeightCalculatorCard
                t={t} language={lang}
                ageYears={ageYears} setAgeYears={setAgeYears}
                weightKgOverride={weightKgOverride} setWeightKgOverride={setWeightKgOverride}
              />
            </ResponsiveColumn>
            <ResponsiveColumn>
              <ResultCard key={inputKey} t={t} lang={lang} result={{ ...weight, ...energy }} />
            </ResponsiveColumn>
          </ResponsiveColumns>

          {storageStatus === "unreadable" ? (
            <Text accessibilityRole="alert" style={{ color: theme.colors.warn }}>
              {da ? "Indstillinger kunne ikke læses sikkert. Medicinberegning er spærret. Kontrollér enhedens lager og genstart appen."
                : "Cannot safely read settings. Medication calculations blocked. Check device storage and reopen the app."}
            </Text>
          ) : (
            <DoseCalculatorCard key={inputKey} t={t} lang={lang} meds={settings.meds} {...weight} />
          )}

          <ClinicalDisclosure
            disclaimer={t("wjd_page_disclaimer")}
            sourcesIntro={da
              ? "Akutberedskabet, udskrifter fra 03-04-2026. Aktuel gyldighed og lokal godkendelse af værktøjet er ikke bekræftet."
              : "Akutberedskabet copies printed 2026-04-03. Current validity and local approval of this tool are unconfirmed."}
            sources={[
              ...instructions.map(([danish, english, version, effective, review, id]) => ({
                id, title: `${da ? danish : english} · v${version}`,
                subtitle: da ? `Fra ${effective} · Planlagt revision ${review}` : `From ${effective} · Review due ${review}`,
                url: `https://drive.google.com/file/d/${id}/view?usp=sharing`,
              })),
              {
                id: "drg-2025",
                title: da ? "Dansk Råd for Genoplivning · Børn 2025" : "Danish Resuscitation Council · Children 2025",
                subtitle: da ? "Aldersestimat 1–10 år. Kontrollér vægt og lokal instruks." : "Age estimate 1–10 years. Check weight and local guidance.",
                url: "https://genoplivning.dk/wp-content/uploads/2026/01/ALS_folder_born_2025.pdf",
              },
              {
                id: "erc-2025",
                title: "ERC 2025 · Paediatric Life Support",
                subtitle: da ? "Initial defibrillering. Appens faste loft og aldersestimat skal verificeres lokalt."
                  : "Initial defibrillation. Confirm the fixed app limit and age formula locally.",
                url: "https://www.sciencedirect.com/science/article/pii/S0300957225002795",
              },
              {
                id: "medicine-source-folder",
                title: da ? "Samlet mappe med medicinkilder" : "Folder with medication sources",
                url: "https://drive.google.com/drive/folders/16VfsoyO-JrI934rgZCRCebiU27lXKMTm?usp=sharing",
              },
            ]}
          />
        </ScrollView>
      </Screen>
    </Background>
  );
}
