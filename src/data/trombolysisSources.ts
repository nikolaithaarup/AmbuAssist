const instructionUrl = "https://drive.google.com/file/d/1OkBVMtLW6QJ30AYCjIQZc7YFNNlOMpmV/view?usp=sharing";
const rotaUrl = "https://www.sundhed.dk/sundhedsfaglig/information-til-praksis/hovedstaden/almen-praksis/patientbehandling/patientforloeb/visitation-hovedside/visitationsmeddelelser-ny/neurologi-og-neurofysiologi/apopleksi-og-trombolyse-tci-ny/";
const childUrl = "https://nnbv.dk/iskaemisk-stroke-hos-boern-alder-29-dage-17-aar/";

// Available offline as well as in the optional reference seed. Source dates
// refer to the documents themselves, not the time of download or seeding.
export const TROMBOLYSIS_COPIES = [
  {
    id: "1",
    title: {
      da: "Cerebral apopleksi, præhospital håndtering og visitation",
      en: "Cerebral apoplexy, prehospital management and destination",
    },
    subtitle: {
      da: "Akutberedskabet · Instruks v18 fra 2. oktober 2025. Kopi fra 17. april 2026. Kontrollér gældende version.",
      en: "Emergency Medical Services · Instruction v18, effective 2 October 2025. Copy dated 17 April 2026. Check the current version.",
    },
    url: { da: instructionUrl, en: instructionUrl },
  },
];

export const TROMBOLYSIS_CONTEXT = [
  {
    id: "regionh-stroke-duty",
    title: {
      da: "Region Hovedstaden · Apopleksi (stroke) og trombolyse (TCI)",
      en: "Capital Region of Denmark · Stroke and thrombolysis (TCI)",
    },
    subtitle: {
      da: "Visitationsmeddelelse på sundhed.dk, gældende fra maj 2026. Se døgnvagt og telefonnumre.",
      en: "Referral notice on sundhed.dk, effective May 2026. See duty hours and contact numbers.",
    },
    url: { da: rotaUrl, en: rotaUrl },
  },
  {
    id: "nnbv-paediatric-stroke",
    title: {
      da: "Dansk Neurologisk Selskab · Iskæmisk stroke hos børn",
      en: "Danish Neurological Society · Ischaemic stroke in children",
    },
    subtitle: {
      da: "Præhospital visitation for børn fra 29 dage til 17 år. Opdateret 16. september 2026.",
      en: "Prehospital referral for children aged 29 days to 17 years. Updated 16 September 2026.",
    },
    url: { da: childUrl, en: childUrl },
  },
];
