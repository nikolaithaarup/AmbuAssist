import { useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSettings, type DoseUnit, type Language, type MedConfig } from "../../../state/settings";
import { Card, Input, Label, PrimaryButton, Title } from "../../../ui/Ui";
import { theme } from "../../../ui/theme";
import type { Translate } from "../types";
import { unitLabel } from "../utils/formatting";
import { changeUnit, medicationDraft, medicationFromDraft, type MedicationDraft } from "../utils/medicationDraft";
import { medicationHold } from "../utils/medicationReview";
import { Header } from "./Header";

const caution = { color: theme.colors.warn, fontSize: 13 };
const detail = { color: theme.colors.mutedText, fontSize: 13 };
const action = { color: theme.colors.accentMuted, fontWeight: "700" as const };
const button = { minHeight: 44, justifyContent: "center" as const };
const mass: DoseUnit[] = ["ug", "mg", "g"];

function MedicationEditor({ draft, lang, t, onUpdate, onRemove }: {
  draft: MedicationDraft;
  lang: Language;
  t: Translate;
  onUpdate: (draft: MedicationDraft) => void;
  onRemove: () => void;
}) {
  const [blocked, setBlocked] = useState(false);
  const [removing, setRemoving] = useState(false);
  const da = lang === "da";
  const update = (patch: Partial<MedicationDraft>) => {
    setBlocked(false);
    onUpdate({ ...draft, ...patch });
  };
  const setUnit = (field: "doseUnit" | "concUnit", unit: DoseUnit) => {
    const next = changeUnit(draft, field, unit);
    setBlocked(!next);
    if (next) onUpdate(next);
  };
  const unitOptions = (field: "doseUnit" | "concUnit") => {
    const units: DoseUnit[] = field === "doseUnit" ? [...mass, "IE"] : draft.doseUnit === "IE" ? ["IE"] : mass;
    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {units.map((unit) => (
          <Pressable key={unit}
            testID={`wjd-med-${field}-${draft.id}-${unit}`}
            accessibilityRole="radio" accessibilityState={{ checked: draft[field] === unit }}
            onPress={() => setUnit(field, unit)}
            style={{ ...button, minWidth: 44, alignItems: "center", paddingHorizontal: 10, borderRadius: 12,
              backgroundColor: draft[field] === unit ? "rgba(174,190,144,0.28)" : "rgba(0,0,0,0.12)" }}>
            <Text style={{ color: theme.colors.text, fontWeight: draft[field] === unit ? "900" : "500" }}>
              {unitLabel(unit, lang)}{field === "doseUnit" ? "/kg" : "/mL"}
            </Text>
          </Pressable>
        ))}
      </View>
    );
  };
  const numberInput = (field: "dosePerKg" | "maxDose" | "concentration", label: string) => (
    <View style={{ gap: 5 }}>
      <Label>{label}</Label>
      <Input
        testID={`wjd-med-${field}-${draft.id}`} accessibilityLabel={label}
        autoComplete="off" textContentType="none"
        keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "decimal-pad"}
        value={draft[field]} onChangeText={(text) => update({ [field]: text })}
        style={{ minHeight: 44, paddingVertical: 8 }}
      />
    </View>
  );
  const doseLabel = unitLabel(draft.doseUnit, lang);
  const optional = da ? " (valgfri)" : " (optional)";
  return (
    <View style={{ gap: 9 }}>
      <Label>{t("settings_med_name")}</Label>
      <Input testID={`wjd-med-name-${draft.id}`} accessibilityLabel={t("settings_med_name")}
        autoComplete="off" textContentType="none" value={draft.name}
        onChangeText={(name) => update({ name })} placeholder={t("settings_med_name_placeholder")} />
      <Pressable accessibilityRole="switch" accessibilityState={{ checked: draft.enabled }}
        onPress={() => update({ enabled: !draft.enabled })} style={button}>
        <Text style={action}>{draft.enabled ? (da ? "☑ Aktiv" : "☑ Enabled") : (da ? "☐ Deaktiveret" : "☐ Disabled")}</Text>
      </Pressable>
      <Text style={detail}>{da
        ? "Enhedsskift omregner dosis og maksimum sammen. Skift mellem IE og masse kræver ny indtastning."
        : "Dose and limit convert together. Switching between IU and mass requires re-entry."}</Text>
      {draft.reenter && <Text style={caution}>{da ? "Angiv dosis, grænse og styrke igen for den nye enhed." : "Re-enter dose, limit and strength for the new unit."}</Text>}
      {unitOptions("doseUnit")}
      {numberInput("dosePerKg", `${t("wjd_dose")} · ${doseLabel}/kg`)}
      {numberInput("maxDose", `${da ? "Maks. dosis" : "Maximum dose"} · ${doseLabel}${draft.capRequired ? "" : optional}`)}
      {unitOptions("concUnit")}
      {numberInput("concentration", `${da ? "Styrke" : "Concentration"} · ${unitLabel(draft.concUnit, lang)}/mL${draft.concentrationRequired ? "" : optional}`)}
      {blocked && <Text accessibilityRole="alert" style={caution}>{da ? "Enheden blev ikke ændret. Ret ugyldige værdier." : "Unit unchanged. Correct invalid values."}</Text>}
      {!medicationFromDraft(draft) && <Text accessibilityRole="alert" style={caution}>{da
        ? "Angiv navn og positive decimaltal uden tusindtalsseparator. Et eksisterende maksimum må ikke slettes."
        : "Enter a name and positive decimals without grouping. An existing limit cannot be removed."}</Text>}
      {removing ? (
        <View>
          <Text style={caution}>{t("settings_remove_confirm")}</Text>
          <Pressable onPress={onRemove} style={button}><Text style={caution}>{t("remove")}</Text></Pressable>
          <Pressable onPress={() => setRemoving(false)} style={button}><Text style={action}>{t("cancel")}</Text></Pressable>
        </View>
      ) : <Pressable onPress={() => setRemoving(true)} style={button}><Text style={caution}>{t("remove")}</Text></Pressable>}
    </View>
  );
}

export function MedicationSettings({ t, close }: { t: Translate; close: () => void }) {
  const { settings, setSettings, resetSettings, storageStatus } = useSettings();
  const [drafts, setDrafts] = useState(() => settings.meds.map(medicationDraft));
  const [expanded, setExpanded] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const lang = settings.language;
  const da = lang === "da";
  const meds = drafts.map(medicationFromDraft);
  const invalid = meds.includes(null);
  const save = () => {
    if (invalid || storageStatus === "unreadable") return;
    setSettings((current) => ({ ...current, meds: meds as MedConfig[] }));
    close();
  };
  return (
    <>
      <Header title={t("wjd_settings_title")} inSettings rightLabel={t("close")} onRightPress={close} />
      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <Card>
          <Title style={{ fontSize: 20, lineHeight: 25 }}>{t("settings_meds_title")}</Title>
          <Text style={caution}>{da ? "Lokale indstillinger. Ingen patientoplysninger. Kontrollér værdierne mod gældende instruks." : "Local settings. No patient information. Check all values against current instructions."}</Text>
          <Pressable testID="wjd-add" style={button} accessibilityRole="button" onPress={() => {
            const next = medicationDraft();
            setDrafts((old) => [next, ...old]);
            setExpanded(next.id);
          }}><Text style={action}>{t("settings_add_med")}</Text></Pressable>
          {drafts.map((draft, index) => {
            const med = meds[index];
            const hold = med ? medicationHold(med, lang) : null;
            return (
              <View key={draft.id} style={{ borderTopWidth: 1, borderTopColor: theme.colors.cardBorder, gap: 6, paddingVertical: 6 }}>
                <Pressable testID={`wjd-med-expand-${draft.id}`} accessibilityRole="button"
                  accessibilityState={{ expanded: expanded === draft.id }} style={button}
                  onPress={() => setExpanded((current) => current === draft.id ? null : draft.id)}>
                  <Text style={{ color: theme.colors.text, fontWeight: "800" }}>
                    {expanded === draft.id ? "⌃ " : "⌄ "}{draft.name || (da ? "Ny medicin" : "New medicine")}
                    {!draft.enabled && (da ? " · Deaktiveret" : " · Disabled")}
                  </Text>
                  {!med && <Text style={caution}>{da ? "Kræver rettelse" : "Correction required"}</Text>}
                  {hold && <Text style={caution}>{da ? "Spærret. " : "On hold. "}{hold}</Text>}
                  {med && !hold && expanded !== draft.id && <Text style={detail}>
                    {draft.dosePerKg} {unitLabel(draft.doseUnit, lang)}/kg
                    {draft.maxDose && ` · max ${draft.maxDose} ${unitLabel(draft.doseUnit, lang)}`}
                    {draft.concentration && ` · ${draft.concentration} ${unitLabel(draft.concUnit, lang)}/mL`}
                  </Text>}
                </Pressable>
                {expanded === draft.id && <MedicationEditor draft={draft} lang={lang} t={t}
                  onUpdate={(next) => setDrafts((old) => old.map((m) => m.id === next.id ? next : m))}
                  onRemove={() => setDrafts((old) => old.filter((m) => m.id !== draft.id))} />}
              </View>
            );
          })}
        </Card>
        {invalid && <Text style={caution}>{da ? "Ret markerede lægemidler før du gemmer." : "Correct marked medicines before saving."}</Text>}
        <PrimaryButton label={t("settings_save")} disabled={invalid} onPress={save} />
        {resetting ? (
          <View>
            <Text style={caution}>{t("settings_reset_confirm")}</Text>
            <Pressable style={button} onPress={() => { resetSettings(); close(); }}><Text style={caution}>{t("reset")}</Text></Pressable>
            <Pressable style={button} onPress={() => setResetting(false)}><Text style={action}>{t("cancel")}</Text></Pressable>
          </View>
        ) : <Pressable style={button} onPress={() => setResetting(true)}><Text style={caution}>{t("settings_reset")}</Text></Pressable>}
      </ScrollView>
    </>
  );
}
