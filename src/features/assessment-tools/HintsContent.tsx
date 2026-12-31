import type { ReferenceDoc } from "../../services/referenceService";
import { ClinicalContainment } from "../../ui/ClinicalContainment";
export default function HintsContent(_props: { lang: "en" | "da"; reference: ReferenceDoc | null }) {
  // Do not display the old diagnostic pathway or its diagram before the examiner/applicability gate is approved.
  return <ClinicalContainment testID="hints-containment"
    reasonDa="HINTS+ fortolkning og flowdiagram er tilbageholdt, indtil krav til uddannelse, patientgruppe og lokale instrukser er verificeret."
    reasonEn="HINTS+ interpretation and diagram are withheld until training, patient eligibility and local instructions are verified." />;
}
