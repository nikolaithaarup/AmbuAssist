import { ClinicalContainmentPage } from "../../src/ui/ClinicalContainment";

export default function WeightJouleDose() {
  // Do not mount historical dose or energy calculations or settings. Stored configurations
  // are preserved for review because previous unit relabelling can have changed their meaning.
  return <ClinicalContainmentPage testID="dose-containment"
    reasonDa="Vægt-, energi- og medicinberegneren afventer sikker kontrol af vægt, enheder, styrker og udstyr. Ingen dosis eller energiværdi vises."
    reasonEn="Weight, energy and medication calculations await verification of weight, units, strengths and equipment. No dose or energy result is shown." />;
}
