import { ClinicalContainmentPage } from "../../src/ui/ClinicalContainment";

export default function Trombolysis() {
  // The old clock used device-local dates and had no patient-group or temporary-diversion checks.
  return <ClinicalContainmentPage testID="thrombolysis-containment"
    reasonDa="Automatisk valg af vagthospital og opkald er midlertidigt tilbageholdt, indtil tidszone, patientgruppe og kontaktinstruks er verificeret."
    reasonEn="Automatic duty-hospital selection and calling are withheld until the time zone, patient group and contact instruction are verified." />;
}
