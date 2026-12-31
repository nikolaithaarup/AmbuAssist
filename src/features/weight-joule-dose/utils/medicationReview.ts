import { toMg } from "../../../domain/medication/units";
import { validMedication } from "../../../domain/medication/validation";
import type { Language, MedConfig } from "../../../state/settings";

// These are release holds, not alternative dosing rules. The clinical owner
// must reconcile local instructions and the limitations in DOSE_SAFETY.md.
export function medicationHold(med: MedConfig, lang: Language): string | null {
  const da = lang === "da";
  if (!validMedication(med)) return da ? "Ugyldige indstillinger." : "Invalid settings.";
  const name = med.name.toLowerCase();
  if (med.id === "ketamine" || /ketamin/.test(name)) {
    return da ? "Præparat, aldersgrænse og maks. dosis er uafklarede." : "Formulation, age restriction and maximum dose unresolved.";
  }
  if (med.id === "heparin" || /heparin/.test(name)) {
    return da ? "Vægtbaseret regel er ikke bekræftet. Kontrollér ordination." : "Weight-based rule unconfirmed. Check the order.";
  }
  if (med.id === "amiodarone" || /amiodaron/.test(name)) {
    return da ? "Maks. enkeltdosis afhænger af behandlingsforløbet." : "Single-dose limit depends on the treatment sequence.";
  }
  if (med.id === "fentanyl" || /fentanyl/.test(name)) {
    return da ? "Individuel tilpasning og samlet dosis er ikke dækket." : "Individual adjustment and cumulative dose are not covered.";
  }
  if (med.id === "adrenaline_iv" || /adrenalin|epinephrin/.test(name)) {
    // A user-added strength is outside the reviewed dose-only configuration.
    // In particular, stock concentration cannot establish a prepared dilution.
    if (med.concentration !== undefined) {
      return da ? "Styrke og fortynding er ikke verificeret. Ingen beregning." : "Strength and dilution unverified. Calculation withheld.";
    }
    if (med.id !== "adrenaline_iv" || med.name !== "Adrenaline (IV)" ||
        toMg(med.dosePerKg, med.doseUnit) !== 0.01 || toMg(med.maxDose ?? NaN, med.doseUnit) !== 1) {
      return da ? "Afviger fra det gennemgåede beregningsgrundlag." : "Does not match the reviewed arithmetic.";
    }
  }
  return null;
}
