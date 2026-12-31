import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useT } from "../../i18n/useT";
import {
  useSettings,
  type AppSettings,
  type DoseUnit,
  type MedConfig,
} from "../../state/settings";
import {
  getReference,
  type ReferenceDoc,
} from "../../services/referenceService";
import { Background } from "../../ui/Background";
import { ClinicalDisclosure } from "../../ui/ClinicalDisclosure";
import {
  Card,
  Input,
  Label,
  PrimaryButton,
  ResponsiveColumn,
  ResponsiveColumns,
  Row,
  Screen,
  Subtle,
  Title,
} from "../../ui/Ui";
import { theme } from "../../ui/theme";
import { useSuccessHaptic } from "../../ui/useSuccessHaptic";
import { DoseCalculatorCard } from "./components/DoseCalculatorCard";
import { Header } from "./components/Header";
import { ResultCard } from "./components/ResultCard";
import { WeightCalculatorCard } from "./components/WeightCalculatorCard";
import { useDoseCalculation } from "./hooks/useDoseCalculation";
import { useJouleCalculation } from "./hooks/useJouleCalculation";
import { useWeightCalculation } from "./hooks/useWeightCalculation";
import type { MedFieldText } from "./types";
import {
  fmtNum,
  unitLabel,
} from "./utils/formatting";
import { toNum } from "./utils/parsing";
import { newMed, nextMassUnit, tOr, changeDoseUnit, changeConcentrationUnit, nextConcentrationUnit } from "./utils/stateHelpers";

export function WeightJouleDoseScreen() {
  const { settings, setSettings, resetSettings, isReady } = useSettings();
  const { t } = useT();

  const [showSettings, setShowSettings] = useState(false);
  const [reference, setReference] = useState<ReferenceDoc | null>(null);

  /** ---------- calculator state ---------- */
  const [ageYears, setAgeYears] = useState("");
  const [weightKgOverride, setWeightKgOverride] = useState("");

  /** ---------- settings state ---------- */
  const safeSettings = useMemo<AppSettings>(() => {
    return {
      ...settings,
      meds: Array.isArray(settings.meds) ? settings.meds : [],
    };
  }, [settings]);

  const [draft, setDraft] = useState<AppSettings>(safeSettings);
  const [medText, setMedText] = useState<Record<string, MedFieldText>>({});
  const [pendingUnitChanges, setPendingUnitChanges] = useState<Record<string,MedConfig>>({});
  const [medInputError, setMedInputError] = useState(false);
  const [expandedMedId, setExpandedMedId] = useState<string | null>(null);

  const MEDICINE_FOLDER_URL =
    "https://drive.google.com/drive/folders/16VfsoyO-JrI934rgZCRCebiU27lXKMTm?usp=sharing";

  const ADRENALINE_URL =
    "https://drive.google.com/file/d/16c6SlduR87W5q6HYHIeDN5YHq_66QeI1/view?usp=sharing";

  const AMIODARON_URL =
    "https://drive.google.com/file/d/1XRcxE4FfTeQi-GhOVi-AnuMfSOMeBpve/view?usp=sharing";

  const FENTANYL_URL =
    "https://drive.google.com/file/d/1nOvdom_I7opEDVIJNyBIlOFekYNTBrve/view?usp=sharing";

  const HEPARIN_URL =
    "https://drive.google.com/file/d/11oxmBDzYN_dMW1QNT2FM8Hp63pnTSH2W/view?usp=sharing";

  const SKETAMIN_URL =
    "https://drive.google.com/file/d/1qs-4YA5GqsrKTkKI2alWHGTk_4O4dH5W/view?usp=sharing";

  useEffect(() => {
    let active = true;

    async function loadReference() {
      const data = await getReference("wjd");
      if (!active) return;
      setReference(data);
    }

    loadReference();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isReady) setDraft(safeSettings);
  }, [isReady, safeSettings]);

  useEffect(() => {
    if (isReady) setMedText({});
  }, [isReady]);

  const weightCalculation = useWeightCalculation(
    ageYears,
    weightKgOverride,
    settings,
  );
  // The ambulance quick tool always uses 4 J/kg; there is no per-patient energy override.
  const jouleCalculation = useJouleCalculation(weightCalculation.weightKg);
  const medRows = useDoseCalculation(weightCalculation.weightKg, settings.meds);
  const computed = isReady
    ? { ...weightCalculation, ...jouleCalculation, medRows }
    : null;
  useSuccessHaptic(
    !!computed &&
      Number.isFinite(computed.weightKg) &&
      Number.isFinite(computed.joules),
  );

  if (!computed) {
    return (
      <Background>
        <Screen>
          <Subtle>{t("loading")}</Subtle>
        </Screen>
      </Background>
    );
  }

  /** ---------- settings actions ---------- */
  const commitMedText = (p: AppSettings): AppSettings => {
    const meds = (p.meds ?? []).map((m) => {
      const tt = medText[m.id];
      if (!tt) return m;

      let dosePerKg = m.dosePerKg;
      if (tt.dosePerKg !== undefined) {
        const s = tt.dosePerKg.trim();
        const v = toNum(s);
        if (s === "") dosePerKg = 0;
        else if (Number.isFinite(v)) dosePerKg = v;
      }

      let maxDose = m.maxDose;
      if (tt.maxDose !== undefined) {
        const s = tt.maxDose.trim();
        const v = toNum(s);
        if (s === "") maxDose = undefined;
        else if (Number.isFinite(v)) maxDose = v;
      }

      let concentration = m.concentration;
      if (tt.concentration !== undefined) {
        const s = tt.concentration.trim();
        const v = toNum(s);
        if (s === "") concentration = undefined;
        else if (Number.isFinite(v)) concentration = v;
      }

      const concUnit = m.doseUnit === "IE" ? "IE" : m.concUnit;

      return { ...m, dosePerKg, maxDose, concentration, concUnit };
    });

    return { ...p, meds };
  };

  const validatePending = () => {
    const valid = Object.values(medText).every(fields => Object.values(fields).every(value =>
      value === undefined || value.trim() === "" || (Number.isFinite(toNum(value)) && toNum(value) >= 0)));
    setMedInputError(!valid);
    return valid;
  };
  const saveSettings = () => {
    if (!validatePending()) return;
    const next = commitMedText(draft);
    if (next.meds.some(m => pendingUnitChanges[m.id] && (!Number.isFinite(m.dosePerKg) || m.dosePerKg <= 0))) { setMedInputError(true); return; }
    setPendingUnitChanges({});
    setDraft(next);
    setSettings(next);
    setMedText({});
    setExpandedMedId(null);
    setShowSettings(false);
  };

  const closeSettings = () => {
    setDraft(safeSettings);
    setMedText({});
    setPendingUnitChanges({});
    setMedInputError(false);
    setExpandedMedId(null);
    setShowSettings(false);
  };
  const changeQuantityKind = (id: string) => {
    if (!validatePending()) return;
    const committed = commitMedText(draft);
    const current = committed.meds.find(med => med.id === id);
    if (!current) return;
    const original = pendingUnitChanges[id];
    // Toggling back before saving restores the original typed quantities.
    const next = original ? { ...current, doseUnit: original.doseUnit, dosePerKg: original.dosePerKg,
      maxDose: original.maxDose, concUnit: original.concUnit, concentration: original.concentration }
      : changeDoseUnit(current, current.doseUnit === "IE" ? "mg" : "IE");
    const pending = { ...pendingUnitChanges };
    if (original) delete pending[id]; else pending[id] = current;
    setPendingUnitChanges(pending);
    setDraft({ ...committed, meds: committed.meds.map(med => med.id === id ? next : med) });
    setMedText({});
  };
  const addMed = () => {
    const med = newMed();
    setDraft((p) => ({ ...p, meds: [...(p.meds ?? []), med] }));
    setExpandedMedId(med.id);
  };

  const removeMed = (id: string) => {
    setExpandedMedId((current) => current === id ? null : current);
    setDraft((p) => ({
      ...p,
      meds: (p.meds ?? []).filter((x) => x.id !== id),
    }));
    setMedText((p) => {
      const copy = { ...p };
      delete copy[id];
      return copy;
    });
  };

  const numKeyboard =
    Platform.OS === "ios" ? "numbers-and-punctuation" : "decimal-pad";

  /** ---------- SETTINGS VIEW ---------- */
  if (showSettings) {
    return (
      <Background>
        <Screen>
          <Header
            title={t("wjd_settings_title")}
            subtitle=""
            inSettings
            rightLabel={t("close")}
            onRightPress={closeSettings}
          />

          <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
            <Card>
              <Title style={{ fontSize: 20, lineHeight: 25 }}>{t("settings_meds_title")}</Title>

              <View style={{ marginTop: 10, alignItems: "flex-start" }}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={addMed}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  style={{
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: theme.colors.cardBorder,
                    backgroundColor: "rgba(220,220,220,0.18)",
                  }}
                >
                  <Text style={{ color: theme.colors.text, fontWeight: "800" }}>
                    {t("settings_add_med")}
                  </Text>
                </TouchableOpacity>
              </View>

              {(draft.meds ?? []).length === 0 ? (
                <Text style={{ color: theme.colors.mutedText, marginTop: 10 }}>
                  {t("wjd_noMeds")}
                </Text>
              ) : (
                (draft.meds ?? []).map((m, idx) => {
                  const lang = draft.language;
                  const doseUnitLbl = unitLabel(m.doseUnit, lang);
                  const concUnitLbl = unitLabel(
                    (m.concUnit ?? m.doseUnit) as DoseUnit,
                    lang,
                  );

                  return (
                    <View
                      key={m.id}
                      style={{
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderTopColor: theme.colors.cardBorder,
                        paddingTop: idx === 0 ? 0 : 8,
                        marginTop: idx === 0 ? 0 : 8,
                        gap: 8,
                      }}
                    >
                      <Pressable
                        testID={`wjd-med-expand-${m.id}`}
                        accessibilityRole="button"
                        accessibilityLabel={m.name || (draft.language === "da" ? "Ny medicin" : "New medicine")}
                        accessibilityState={{ expanded: expandedMedId === m.id }}
                        onPress={() => setExpandedMedId((current) => current === m.id ? null : m.id)}
                        style={{ minHeight: 48, paddingVertical: 6, justifyContent: "center", gap: 4 }}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                          <Text style={{ flex: 1, minWidth: 0, color: theme.colors.text, fontWeight: "800", fontSize: 15 }}>
                            {m.name || (draft.language === "da" ? "Ny medicin" : "New medicine")}
                          </Text>
                          <Text style={{ color: theme.colors.accentMuted, fontSize: 17 }}>
                            {expandedMedId === m.id ? "⌃" : "⌄"}
                          </Text>
                        </View>
                        {expandedMedId !== m.id ? (
                          <Text style={{ color: theme.colors.mutedText, fontSize: 12 }}>
                            {m.enabled
                              ? `${fmtNum(m.dosePerKg)} ${doseUnitLbl}/kg${m.concentration === undefined ? "" : ` · ${fmtNum(m.concentration)} ${concUnitLbl}/mL`}`
                              : (draft.language === "da" ? "Deaktiveret" : "Disabled")}
                          </Text>
                        ) : null}
                      </Pressable>
                      {expandedMedId === m.id ? (
                        <>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <View style={{ flex: 1, gap: 6 }}>
                          <Label>{t("settings_med_name")}</Label>
                          <Input
                            value={m.name}
                            keyboardType="default"
                            style={{ minHeight: 44, paddingVertical: 8 }}
                            onChangeText={(tt) =>
                              setDraft((p) => ({
                                ...p,
                                meds: (p.meds ?? []).map((x) =>
                                  x.id === m.id ? { ...x, name: tt } : x,
                                ),
                              }))
                            }
                            placeholder={t("settings_med_name_placeholder")}
                          />
                        </View>

                        <TouchableOpacity
                          activeOpacity={0.7}
                          accessibilityRole="switch"
                          accessibilityLabel={m.name}
                          accessibilityState={{ checked: m.enabled }}
                          onPress={() =>
                            setDraft((p) => ({
                              ...p,
                              meds: (p.meds ?? []).map((x) =>
                                x.id === m.id
                                  ? { ...x, enabled: !x.enabled }
                                  : x,
                              ),
                            }))
                          }
                          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                          style={{
                            width: 56,
                            height: 32,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: theme.colors.cardBorder,
                            backgroundColor: m.enabled
                              ? "rgba(140,233,154,0.22)"
                              : "rgba(0,0,0,0.14)",
                            justifyContent: "center",
                            paddingHorizontal: 6,
                          }}
                        >
                          <View
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: 999,
                              backgroundColor: theme.colors.text,
                              transform: [{ translateX: m.enabled ? 22 : 0 }],
                            }}
                          />
                        </TouchableOpacity>
                      </View>

                      <View style={{ gap: 6 }}>
                        <Label>{tOr(t, "settings_med_dose", "Dose")}</Label>
                        <TouchableOpacity testID={`wjd-med-quantity-kind-${m.id}`} accessibilityRole="button" onPress={() => changeQuantityKind(m.id)}>
                          <Subtle>{m.doseUnit === "IE"
                            ? (draft.language === "da" ? "Skift til masseenhed (indtast nye værdier)" : "Switch to mass unit (re-enter values)")
                            : (draft.language === "da" ? "Skift til IE (indtast nye værdier)" : "Switch to IU (re-enter values)")}</Subtle>
                        </TouchableOpacity>
                        {m.dosePerKg <= 0 ? <Subtle>{draft.language === "da" ? "Angiv dosis i valgt enhed. IE kan ikke omregnes til masse." : "Enter the dose in the selected unit. IU cannot be converted to mass."}</Subtle> : null}

                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 10,
                          }}
                        >
                          <TouchableOpacity
                            activeOpacity={0.7}
                            testID={`wjd-med-dose-unit-${m.id}`}
                            onPress={() => {
                              if (!validatePending()) return;
                              const committed = commitMedText(draft);
                              setDraft({ ...committed, meds: committed.meds.map(x => x.id === m.id
                                ? changeDoseUnit(x, nextMassUnit(x.doseUnit)) : x) });
                              setMedText({});
                            }}
                            hitSlop={{
                              top: 12,
                              bottom: 12,
                              left: 12,
                              right: 12,
                            }}
                            style={{
                              paddingVertical: 10,
                              paddingHorizontal: 12,
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: theme.colors.cardBorder,
                              backgroundColor: "rgba(220,220,220,0.18)",
                            }}
                          >
                            <Text
                              style={{
                                color: theme.colors.text,
                                fontWeight: "800",
                              }}
                            >
                              {doseUnitLbl}/kg
                            </Text>
                          </TouchableOpacity>

                          <View style={{ flex: 1 }}>
                            <Input
                              testID={`wjd-med-dose-${m.id}`}
                              value={
                                medText[m.id]?.dosePerKg ??
                                (m.dosePerKg === undefined
                                  ? ""
                                  : fmtNum(m.dosePerKg))
                              }
                              onChangeText={(tt) =>
                                setMedText((p) => ({
                                  ...p,
                                  [m.id]: { ...(p[m.id] ?? {}), dosePerKg: tt },
                                }))
                              }
                              onBlur={() => {
                                const tt =
                                  medText[m.id]?.dosePerKg ??
                                  (m.dosePerKg === undefined
                                    ? ""
                                    : fmtNum(m.dosePerKg));
                                if (tt.trim() !== "" && (!Number.isFinite(toNum(tt)) || toNum(tt) < 0)) { setMedInputError(true); return; }

                                if (tt.trim() === "") {
                                  setDraft((p) => ({
                                    ...p,
                                    meds: (p.meds ?? []).map((x) =>
                                      x.id === m.id
                                        ? { ...x, dosePerKg: 0 }
                                        : x,
                                    ),
                                  }));
                                } else {
                                  const v = toNum(tt);
                                  if (Number.isFinite(v)) {
                                    setDraft((p) => ({
                                      ...p,
                                      meds: (p.meds ?? []).map((x) =>
                                        x.id === m.id
                                          ? { ...x, dosePerKg: v }
                                          : x,
                                      ),
                                    }));
                                  }
                                }

                                setMedText((p) => ({
                                  ...p,
                                  [m.id]: {
                                    ...(p[m.id] ?? {}),
                                    dosePerKg: undefined,
                                  },
                                }));
                              }}
                              placeholder="e.g. 0,1"
                              keyboardType={numKeyboard}
                              style={{ minHeight: 44, paddingVertical: 8 }}
                            />
                          </View>
                        </View>
                      </View>

                      <View style={{ gap: 6 }}>
                        <Label>{draft.language === "da" ? "Maks. dosis (valgfri)" : "Maximum dose (optional)"}</Label>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 10,
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Input
                              value={
                                medText[m.id]?.maxDose ??
                                (m.maxDose === undefined
                                  ? ""
                                  : fmtNum(m.maxDose))
                              }
                              onChangeText={(tt) =>
                                setMedText((p) => ({
                                  ...p,
                                  [m.id]: { ...(p[m.id] ?? {}), maxDose: tt },
                                }))
                              }
                              onBlur={() => {
                                const tt =
                                  medText[m.id]?.maxDose ??
                                  (m.maxDose === undefined
                                    ? ""
                                    : fmtNum(m.maxDose));
                                if (tt.trim() !== "" && (!Number.isFinite(toNum(tt)) || toNum(tt) < 0)) { setMedInputError(true); return; }

                                setDraft((p) => ({
                                  ...p,
                                  meds: (p.meds ?? []).map((x) => {
                                    if (x.id !== m.id) return x;

                                    if (tt.trim() === "")
                                      return { ...x, maxDose: undefined };

                                    const v = toNum(tt);
                                    return Number.isFinite(v)
                                      ? { ...x, maxDose: v }
                                      : x;
                                  }),
                                }));

                                setMedText((p) => ({
                                  ...p,
                                  [m.id]: {
                                    ...(p[m.id] ?? {}),
                                    maxDose: undefined,
                                  },
                                }));
                              }}
                              placeholder="e.g. 10"
                              keyboardType={numKeyboard}
                              style={{ minHeight: 44, paddingVertical: 8 }}
                            />
                          </View>
                          <Text style={{ color: theme.colors.mutedText }}>
                            {doseUnitLbl}
                          </Text>
                        </View>
                      </View>

                      <View style={{ gap: 6 }}>
                        <Label>{t("settings_med_conc")}</Label>
                        {((m.concUnit ?? m.doseUnit) === "IE") !== (m.doseUnit === "IE") ? <Subtle>{draft.language === "da" ? "Styrken har en uforenelig enhed. Vælg den korrekte enhed, og indtast styrken igen." : "The concentration has an incompatible unit. Select the compatible unit and re-enter concentration."}</Subtle> : null}

                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 10,
                          }}
                        >
                          <TouchableOpacity
                            activeOpacity={0.7}
                            testID={`wjd-med-conc-unit-${m.id}`}
                            onPress={() => {
                              if (!validatePending()) return;
                              const committed = commitMedText(draft);
                              setDraft({ ...committed, meds: committed.meds.map(x => {
                                if (x.id !== m.id) return x;
                                return changeConcentrationUnit(x, nextConcentrationUnit(x));
                              }) });
                              setMedText({});
                            }}
                            hitSlop={{
                              top: 12,
                              bottom: 12,
                              left: 12,
                              right: 12,
                            }}
                            style={{
                              paddingVertical: 10,
                              paddingHorizontal: 12,
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: theme.colors.cardBorder,
                              backgroundColor: "rgba(220,220,220,0.18)",
                            }}
                          >
                            <Text
                              style={{
                                color: theme.colors.text,
                                fontWeight: "800",
                              }}
                            >
                              {concUnitLbl}/mL
                            </Text>
                          </TouchableOpacity>

                          <View style={{ flex: 1 }}>
                            <Input
                              value={
                                medText[m.id]?.concentration ??
                                (m.concentration === undefined
                                  ? ""
                                  : fmtNum(m.concentration))
                              }
                              onChangeText={(tt) =>
                                setMedText((p) => ({
                                  ...p,
                                  [m.id]: {
                                    ...(p[m.id] ?? {}),
                                    concentration: tt,
                                  },
                                }))
                              }
                              onBlur={() => {
                                const tt =
                                  medText[m.id]?.concentration ??
                                  (m.concentration === undefined
                                    ? ""
                                    : fmtNum(m.concentration));
                                if (tt.trim() !== "" && (!Number.isFinite(toNum(tt)) || toNum(tt) < 0)) { setMedInputError(true); return; }

                                setDraft((p) => ({
                                  ...p,
                                  meds: (p.meds ?? []).map((x) => {
                                    if (x.id !== m.id) return x;

                                    if (tt.trim() === "")
                                      return {
                                        ...x,
                                        concentration: undefined,
                                        concUnit:
                                          x.doseUnit === "IE"
                                            ? "IE"
                                            : x.concUnit,
                                      };

                                    const v = toNum(tt);
                                    return Number.isFinite(v)
                                      ? {
                                          ...x,
                                          concentration: v,
                                          concUnit:
                                            x.doseUnit === "IE"
                                              ? "IE"
                                              : x.concUnit,
                                        }
                                      : x;
                                  }),
                                }));

                                setMedText((p) => ({
                                  ...p,
                                  [m.id]: {
                                    ...(p[m.id] ?? {}),
                                    concentration: undefined,
                                  },
                                }));
                              }}
                              placeholder="e.g. 5,0"
                              keyboardType={numKeyboard}
                              style={{ minHeight: 44, paddingVertical: 8 }}
                            />
                          </View>
                        </View>
                      </View>

                      <View style={{ alignItems: "flex-start" }}>
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            Alert.alert(
                              t("remove"),
                              t("settings_remove_confirm"),
                              [
                                { text: t("cancel"), style: "cancel" },
                                {
                                  text: t("remove"),
                                  style: "destructive",
                                  onPress: () => removeMed(m.id),
                                },
                              ],
                            );
                          }}
                          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                          style={{
                            paddingVertical: 10,
                            paddingHorizontal: 12,
                            borderRadius: 12,
                            borderWidth: 1,
                            borderColor: theme.colors.cardBorder,
                            backgroundColor: "rgba(255,107,107,0.10)",
                          }}
                        >
                          <Text
                            style={{
                              color: theme.colors.text,
                              fontWeight: "800",
                            }}
                          >
                            {t("remove")}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      </>
                      ) : null}
                    </View>
                  );
                })
              )}
            </Card>

            {medInputError ? <Text style={{color:theme.colors.warn}}>{draft.language === "da" ? "Ret ugyldige medicinværdier, og indtast en ny positiv dosis efter skift mellem masse og IE, inden du gemmer." : "Correct invalid medication values and enter a new positive dose after switching between mass and IU before saving."}</Text> : null}
            <PrimaryButton label={t("settings_save")} onPress={saveSettings} />

            <Pressable
              onPress={() => {
                Alert.alert(t("reset"), t("settings_reset_confirm"), [
                  { text: t("cancel"), style: "cancel" },
                  {
                    text: t("reset"),
                    style: "destructive",
                    onPress: () => {
                      resetSettings();
                      setShowSettings(false);
                    },
                  },
                ]);
              }}
              style={{
                paddingVertical: 14,
                alignItems: "center",
                borderRadius: 14,
                borderWidth: 1,
                borderColor: theme.colors.cardBorder,
                backgroundColor: "rgba(255,107,107,0.10)",
              }}
            >
              <Text style={{ color: theme.colors.text, fontWeight: "800" }}>
                {t("settings_reset")}
              </Text>
            </Pressable>
          </ScrollView>
        </Screen>
      </Background>
    );
  }

  /* wjd-compact-v1 */
  /** ---------- CALCULATOR VIEW ---------- */
  const lang = settings.language;

  const fallbackSources = [
    {
      id: "wjd-fallback-1",
      title:
        lang === "da"
          ? "Adrenalin – medicininstruks"
          : "Adrenaline – medication instruction",
      subtitle:
        lang === "da"
          ? "Akutberedskabet, Region Hovedstaden. Version, gældende dato og revisionsdato fremgår af dokumentet."
          : "Emergency Medical Services, Capital Region. Version, effective date, and revision date appear in the document.",
      url: ADRENALINE_URL,
    },
    {
      id: "wjd-fallback-2",
      title:
        lang === "da"
          ? "Amiodaron – medicininstruks"
          : "Amiodarone – medication instruction",
      subtitle:
        lang === "da"
          ? "Akutberedskabet, Region Hovedstaden. Version, gældende dato og revisionsdato fremgår af dokumentet."
          : "Emergency Medical Services, Capital Region. Version, effective date, and revision date appear in the document.",
      url: AMIODARON_URL,
    },
    {
      id: "wjd-fallback-3",
      title:
        lang === "da"
          ? "Fentanyl – medicininstruks"
          : "Fentanyl – medication instruction",
      subtitle:
        lang === "da"
          ? "Akutberedskabet, Region Hovedstaden. Version, gældende dato og revisionsdato fremgår af dokumentet."
          : "Emergency Medical Services, Capital Region. Version, effective date, and revision date appear in the document.",
      url: FENTANYL_URL,
    },
    {
      id: "wjd-fallback-4",
      title:
        lang === "da"
          ? "Heparin – medicininstruks"
          : "Heparin – medication instruction",
      subtitle:
        lang === "da"
          ? "Akutberedskabet, Region Hovedstaden. Version, gældende dato og revisionsdato fremgår af dokumentet."
          : "Emergency Medical Services, Capital Region. Version, effective date, and revision date appear in the document.",
      url: HEPARIN_URL,
    },
    {
      id: "wjd-fallback-5",
      title:
        lang === "da"
          ? "S-ketamin – medicininstruks"
          : "S-ketamine – medication instruction",
      subtitle:
        lang === "da"
          ? "Akutberedskabet, Region Hovedstaden. Version, gældende dato og revisionsdato fremgår af dokumentet."
          : "Emergency Medical Services, Capital Region. Version, effective date, and revision date appear in the document.",
      url: SKETAMIN_URL,
    },
    {
      id: "wjd-fallback-6",
      title:
        lang === "da"
          ? "Pædiatriske vægtestimater og energi"
          : "Paediatric weight estimates and energy",
      subtitle:
        lang === "da"
          ? "Vægt- og energiberegninger i dette værktøj er vejledende referenceberegninger og skal altid verificeres mod gældende officielle retningslinjer og lokale instrukser."
          : "Weight and energy calculations in this tool are advisory reference calculations and must always be verified against current official guidance and local instructions.",
    },
  ];

  const renderedSources =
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
        <Header
          title={t("wjd_title")}
          subtitle=""
          rightLabel={t("wjd_openSettings")}
          onRightPress={() => setShowSettings(true)}
        />

        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
          <ResponsiveColumns>
            <ResponsiveColumn>
              <WeightCalculatorCard
                t={t}
                language={settings.language}
                ageYears={ageYears}
                setAgeYears={setAgeYears}
                weightKgOverride={weightKgOverride}
                setWeightKgOverride={setWeightKgOverride}
              />
            </ResponsiveColumn>
            <ResponsiveColumn>
              <ResultCard t={t} result={computed} />
            </ResponsiveColumn>
          </ResponsiveColumns>

          <DoseCalculatorCard t={t} lang={lang} rows={computed.medRows} weightKg={computed.weightKg} />

          <ClinicalDisclosure
            disclaimer={reference?.disclaimer[lang] ?? t("wjd_page_disclaimer")}
            sourcesIntro={reference?.sourcesSub[lang] ?? t("wjd_sources_sub")}
            sources={[
              ...renderedSources,
              {
                id: "medicine-source-folder",
                title: lang === "da"
                  ? "Samlet mappe med medicinkilder"
                  : "Folder with medication sources",
                url: MEDICINE_FOLDER_URL,
              },
            ]}
          />
        </ScrollView>
      </Screen>
    </Background>
  );
}
