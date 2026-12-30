import { validateStoredMedications } from "../domain/medication/validation";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Dispatch, SetStateAction } from "react";
import React, {
  PropsWithChildren,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
} from "react";
import {
  convertDose,
  toMg,
  unitToMgFactor,
  type DoseUnit,
} from "../domain/medication/units";
import {
  estimateWeightKg,
  type WeightFormula,
} from "../domain/paediatric/weight";
import {
  normalizeDestinationCategoryFavouritePreference,
  type DestinationCategoryFavouritePreference,
} from "../domain/destination/categoryFavourites";

export { convertDose, estimateWeightKg, toMg, unitToMgFactor };
export type { DoseUnit, WeightFormula };

export type Language = "en" | "da";

type LanguageDocument = { documentElement: { lang: string } };

export function applyDocumentLanguage(
  language: Language,
  target: LanguageDocument | undefined =
    typeof document === "undefined" ? undefined : document,
) {
  if (target) {
    target.documentElement.lang = language;
  }
}

export type MedConfig = {
  id: string;
  name: string;
  enabled: boolean;
  dosePerKg: number;
  doseUnit: DoseUnit;
  maxDose?: number;

  // concentration is "X unit per mL", where unit is concUnit
  concentration?: number;
  concUnit?: DoseUnit;
};

export type AppSettings = {
  version: 2;
  language: Language;

  defaultJPerKg: number;
  formula: WeightFormula;

  customLinearA: number;
  customLinearB: number;

  meds: MedConfig[];

  /** null means the user has never customized; [] is intentionally empty. */
  destinationCategoryFavourites: DestinationCategoryFavouritePreference;

  // 👇 add this (not required for UI, only for migrations)
  defaultsRev?: number;
};

const STORAGE_KEY = "ambuassist.settings.v3";

const DEFAULTS_REV = 2;

// -------------------- defaults --------------------
const defaultSettings: AppSettings = {
  version: 2,
  defaultsRev: DEFAULTS_REV,
  language: "da",
  defaultJPerKg: 4,
  formula: "APLS_1_5",
  customLinearA: 2,
  customLinearB: 8,
  destinationCategoryFavourites: null,
  meds: [
    {
      id: "fentanyl",
      name: "Fentanyl",
      enabled: true,
      dosePerKg: 1,
      doseUnit: "ug",
      concentration: 50,
      concUnit: "ug",
    },
    {
      id: "ketamine",
      name: "Ketamine",
      enabled: true,
      dosePerKg: 0.25,
      doseUnit: "mg",
      maxDose: 25,
      concentration: 25,
      concUnit: "mg",
    },
    {
      id: "adrenaline_iv",
      name: "Adrenaline (IV)",
      enabled: true,
      dosePerKg: 0.01,
      doseUnit: "mg",
      maxDose: 1,
      // Common concentration can vary by setup, so left unset on purpose
    },
    {
      id: "amiodarone",
      name: "Amiodarone",
      enabled: true,
      dosePerKg: 5,
      doseUnit: "mg",
      maxDose: 450,
      concentration: 50,
      concUnit: "mg",
    },
    {
      id: "heparin",
      name: "Heparin",
      enabled: true,
      dosePerKg: 100,
      doseUnit: "IE",
      maxDose: 10000,
      concentration: 1000,
      concUnit: "IE",
    },
  ],
};

// -------------------- migration from v1 (optional keep) --------------------
type AppSettingsV1 = {
  version: 1;
  language: Language;
  defaultJPerKg: number;
  formula: WeightFormula;
  customLinearA: number;
  customLinearB: number;
  meds: Array<{
    id: string;
    name: string;
    enabled: boolean;
    mgPerKg: number;
    maxMg?: number;
    concentrationMgPerMl?: number;
  }>;
};

function migrateV1toV2(v1: AppSettingsV1): AppSettings {
  // Legacy field names state the unit explicitly. Do not repair malformed
  // numbers or replace a missing medicine with a default on migration.
  const migratedMeds = v1.meds.map((m) => ({
    id: m.id,
    name: m.name,
    enabled: m.enabled,
    dosePerKg: m.mgPerKg,
    doseUnit: "mg" as const,
    maxDose: m.maxMg,
    concentration: m.concentrationMgPerMl,
    concUnit: "mg" as const,
  }));

  return mergeWithDefaults({
    version: 2,
    language: v1.language === "da" ? "da" : "en",
    defaultJPerKg: Number.isFinite(Number(v1.defaultJPerKg))
      ? Number(v1.defaultJPerKg)
      : defaultSettings.defaultJPerKg,
    formula: (v1.formula ?? defaultSettings.formula) as WeightFormula,
    customLinearA: Number.isFinite(Number(v1.customLinearA))
      ? Number(v1.customLinearA)
      : defaultSettings.customLinearA,
    customLinearB: Number.isFinite(Number(v1.customLinearB))
      ? Number(v1.customLinearB)
      : defaultSettings.customLinearB,
    destinationCategoryFavourites: null,
    meds: migratedMeds,
    defaultsRev: 0,
  });
}

function mergeWithDefaults(loaded: AppSettings): AppSettings {
  // An intentional empty list, removals and missing concentrations survive
  // reload. Name-based/default merging can combine unrelated formulations.
  const nextMeds = validateStoredMedications(loaded.meds);

  return {
    ...defaultSettings,
    ...loaded,
    version: 2,
    defaultsRev: DEFAULTS_REV,
    language: loaded.language === "da" ? "da" : "en",
    defaultJPerKg: Number.isFinite(Number(loaded.defaultJPerKg))
      ? Number(loaded.defaultJPerKg)
      : defaultSettings.defaultJPerKg,
    formula: (loaded.formula ?? defaultSettings.formula) as WeightFormula,
    customLinearA: Number.isFinite(Number(loaded.customLinearA))
      ? Number(loaded.customLinearA)
      : defaultSettings.customLinearA,
    customLinearB: Number.isFinite(Number(loaded.customLinearB))
      ? Number(loaded.customLinearB)
      : defaultSettings.customLinearB,
    destinationCategoryFavourites:
      normalizeDestinationCategoryFavouritePreference(
        loaded.destinationCategoryFavourites,
      ),
    meds: nextMeds,
  };
}

function mergeDefaultsV2(raw: AppSettings | AppSettingsV1): AppSettings {
  if (raw?.version === 1) return migrateV1toV2(raw);
  if (raw?.version !== 2) throw new Error("Unrecognized settings");
  return mergeWithDefaults(raw);
}

// -------------------- context --------------------
type Ctx = {
  settings: AppSettings;
  setSettings: Dispatch<SetStateAction<AppSettings>>;
  resetSettings: () => void;
  isReady: boolean;
  storageStatus: "ok" | "unreadable" | "unsaved";
  setLanguage: (lang: Language) => void;
};

const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: PropsWithChildren) {
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [isReady, setIsReady] = useState(false);

  const [storageStatus, setStorageStatus] = useState<Ctx["storageStatus"]>("ok");
  const writes = useRef(Promise.resolve());

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        const loaded = raw === null ? defaultSettings : mergeDefaultsV2(JSON.parse(raw));
        if (active) setSettings(loaded);
      } catch {
        // Preserve the unreadable record. Do not silently restore doses/caps.
        if (active) {
          setStorageStatus("unreadable");
          setSettings({ ...defaultSettings, meds: [] });
        }
      } finally {
        if (active) setIsReady(true);
      }
    })();
    return () => { active = false; };
  }, []);

  const canWrite = isReady && storageStatus !== "unreadable";
  useEffect(() => {
    if (!canWrite) return;
    let active = true;
    writes.current = writes.current.then(async () => {
      try {
        validateStoredMedications(settings.meds);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        if (active) setStorageStatus("ok");
      } catch {
        if (active) setStorageStatus("unsaved");
      }
    });
    return () => { active = false; };
  }, [settings, canWrite]);

  useEffect(() => {
    applyDocumentLanguage(settings.language);
  }, [settings.language]);

  const value = useMemo(
    () => ({
      settings,
      setSettings,
      resetSettings: () => setSettings(defaultSettings),
      storageStatus,
      isReady,
      setLanguage: (lang: Language) =>
        setSettings((p) => ({ ...p, language: lang })),
    }),
    [settings, isReady, storageStatus],
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used within SettingsProvider");
  return ctx;
}
