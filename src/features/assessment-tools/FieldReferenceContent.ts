type ReferenceLink = { label: string; url: string };
type ReferenceSection = {
  id: string;
  title: string;
  paragraphs: readonly string[];
  links: readonly ReferenceLink[];
};
export type FieldReference = {
  id: "radio" | "law";
  title: string;
  note: string;
  sections: readonly ReferenceSection[];
};

const health = "https://www.retsinformation.dk/eli/lta/2026/896";
const children = "https://www.retsinformation.dk/eli/lta/2026/642";
const psychiatry = "https://www.retsinformation.dk/eli/lta/2024/1045";
const criminal = "https://www.retsinformation.dk/eli/lta/2025/1294";
const childConsent = "https://stps.dk/sundhedsfaglig/ansvar-og-retningslinjer/patienters-retsstilling/informeret-samtykke/boern-og-unge";
const reportingGuidance = "https://www.ast.dk/er-du-bekymret-for-et-barn-eller-en-ung";
const municipality = "https://www.borger.dk/familie-og-boern/udsatte-boern-og-unge/boern-i-mistrivsel";

const sepura = { label: "Sepura SC21", url: "https://fccid.io/XX6SC2124W/User-Manual/MOD-17-2158-User-Guide-SC21-Series-v7-0-5322595" };
const firstAmbulance = { label: "SINE-håndbogen · Første ambulance, s. 45–46", url: "https://sikkerhedsnet.dk/-/media/mediefiler/sikkerhedsnet/dokumenter/undervisning/hndbog-i-sine-20-web.pdf#page=45" };
const radioExercises = { label: "CFB · SINE-radioøvelser, øvelse 11", url: "https://sikkerhedsnet.dk/-/media/mediefiler/sikkerhedsnet/dokumenter/undervisning/oevelseskatalog-sundhedsberedskab.pdf#page=8" };
const escort = { label: "Politieskorte · SINE", url: "https://sikkerhedsnet.dk/media/owwlqeqh/netskitse-sund-ambulance-med-politieskorte.pdf" };

const radioDa: FieldReference = {
  id: "radio",
  title: "Radiobrug",
  note: "Sepura · Region Hovedstaden",
  sections: [
    { id: "amk", title: "AMK", paragraphs: [
      "AMK 01–20: Groups → 88XX → Select.",
      "AMK 06: Groups → 8806 → Select.",
      "AMK 00: AMK Lima.",
    ], links: [sepura] },
    { id: "incident", title: "Fremkørsel · Første ambulance", paragraphs: [
      "Håndradio 1: SKS XXX ISL. Håndradio 2: SKS XXX SUND.",
      "Uden tildelt SKS: lokal Default ISL. Vognradio: AMK.",
      "Groups → vælg talegruppen → Select.",
    ], links: [firstAmbulance] },
    { id: "on-scene", title: "På stedet · SKS / opmarch", paragraphs: [
      "På stedet: tildelt SKS SUND.",
      "Ved opmarch: SUND på den ene håndradio, den meldte opmarchgruppe (fx KST) på den anden.",
      "Groups → vælg talegruppen → Select.",
    ], links: [firstAmbulance, radioExercises] },
    { id: "assistance", title: "Politieskorte", paragraphs: [
      "Bestil via AMK.",
      "Groups → vælg den meldte eskortetalegruppe (ASS SKS / SKS ISL) → Select.",
    ], links: [escort] },
  ],
};

const lawDa: FieldReference = {
  id: "law",
  title: "Lovgivning",
  note: "Kort opslag om dansk lov. Følg gældende regional instruks og afklar tvivl med AMK eller ansvarlig læge.",
  sections: [
    { id: "emergency", title: "Øjeblikkeligt behandlingsbehov · § 19", paragraphs: [
      "Ved manglende samtykkekompetence eller alder under 15 år kan behandling startes eller fortsættes uden samtykke, hvis den er påkrævet nu for overlevelse, bedre chance for overlevelse på længere sigt eller et væsentligt bedre behandlingsresultat.",
      "§ 19 giver ikke hjemmel til at tilsidesætte et afslag fra en samtykkekompetent patient.",
    ], links: [{ label: "Sundhedsloven · § 19", url: health }] },
    { id: "consent", title: "Informeret samtykke · §§ 15–16", paragraphs: [
      "Giv forståelig information om den foreslåede behandling, alternativer og relevante risici. Behandling kræver som udgangspunkt informeret samtykke, som kan trækkes tilbage.",
    ], links: [{ label: "Sundhedsloven · §§ 15–16", url: health }] },
    { id: "teen", title: "15–17 år · § 17", paragraphs: [
      "Den unge samtykker normalt selv. Forældremyndighedsindehaveren informeres og inddrages som udgangspunkt. Hvis den unge efter individuel vurdering ikke forstår konsekvenserne, kan forældremyndighedsindehaveren samtykke.",
    ], links: [{ label: "Sundhedsloven · § 17", url: health }, { label: "Styrelsen for Patientsikkerhed · Børn og unge", url: childConsent }] },
    { id: "under15", title: "Under 15 år · Somatik · § 20", paragraphs: [
      "Forældremyndighedsindehaveren samtykker som udgangspunkt. Informér og inddrag barnet i det omfang, barnet forstår situationen, medmindre det kan skade barnet. Se § 19 ved øjeblikkeligt behandlingsbehov.",
    ], links: [{ label: "Sundhedsloven · §§ 19–21", url: health }, { label: "Styrelsen for Patientsikkerhed · Børn og unge", url: childConsent }] },
    { id: "reporting", title: "Skærpet underretningspligt · Barnets lov", paragraphs: [
      "Som fagperson: Underret ved kendskab til eller grund til at antage, at et barn eller en ung under 18 år kan have behov for særlig støtte eller har været udsat for overgreb. § 133 omfatter også visse forhold før fødslen og bekymrende ulovligt skolefravær. § 135 er den almindelige underretningspligt.",
      "Underret barnets kommune med konkrete observationer og udsagn. Bekræft kommunen; skadestedets GPS er ikke nok. Følg lokal instruks ved akut fare. Kommunens frist på 24 timer er til at vurdere akut behov efter modtagelsen, ikke en ventefrist for dig.",
    ], links: [{ label: "Vælg kommune og find underretning · Borger.dk", url: municipality }, { label: "Barnets lov · §§ 133, 135 og 136", url: children }, { label: "Ankestyrelsen · Underretning", url: reportingGuidance }] },
    { id: "psychiatry", title: "Psykiatriloven · Gule og røde papirer", paragraphs: [
      "Søg frivillig medvirken først og vælg mindst indgribende mulighed. Tvangsindlæggelse efter § 5 forudsætter sindssygdom eller en ganske ligestillet tilstand, og at det er uforsvarligt ikke at frihedsberøve med henblik på behandling.",
      "Gule: Uden indlæggelse forringes udsigten til helbredelse eller til en betydelig og afgørende bedring væsentligt. Røde: Nærliggende og væsentlig fare for patienten selv eller andre.",
      "Fra lægens undersøgelse til indlæggelse: Gule snarest muligt, senest efter 7 dage. Røde inden for 24 timer; patienten modtages straks.",
      "Lægen undersøger og udfærdiger erklæringen. Politiet beslutter iværksættelsen og bistår. Modtagende overlæge afgør, om betingelserne er opfyldt. Det er ikke ambulancens afgørelse. Se særreglerne for børn under 15 i § 1.",
    ], links: [{ label: "Psykiatriloven · § 1 og §§ 4–9", url: psychiatry }] },
    { id: "necessity", title: "Nødret · § 14", paragraphs: [
      "Handler om at afværge truende skade på en person eller på ting, ikke om at standse et angreb.",
      "Eksempel: At bryde en låst dør op kan efter omstændighederne være nødret, hvis det er nødvendigt for at redde en person i akut fare, og skaden på døren er mindre væsentlig i forhold til den fare, du afværger. Det er ikke en generel adgangsbeføjelse.",
    ], links: [{ label: "Straffeloven · § 14", url: criminal }] },
    { id: "self-defence", title: "Nødværge · § 13", paragraphs: [
      "Handler om at standse et påbegyndt eller overhængende uretmæssigt angreb, også mod en anden. Det, du gør, skal være nødvendigt og må ikke gå åbenbart ud over det forsvarlige. Ikke en generel hjemmel til tvangsbehandling eller transport.",
    ], links: [{ label: "Straffeloven · § 13", url: criminal }] },
  ],
};

const radioEn: FieldReference = {
  id: "radio",
  title: "Radio use",
  note: "Sepura · Capital Region of Denmark",
  sections: [
    { id: "amk", title: "AMK", paragraphs: [
      "AMK 01–20: Groups → 88XX → Select.",
      "AMK 06: Groups → 8806 → Select.",
      "AMK 00: AMK Lima.",
    ], links: [sepura] },
    { id: "incident", title: "En route · First ambulance", paragraphs: [
      "Handheld 1: SKS XXX ISL. Handheld 2: SKS XXX SUND.",
      "No SKS assigned: local Default ISL. Vehicle radio: AMK.",
      "Groups → choose the talkgroup → Select.",
    ], links: [firstAmbulance] },
    { id: "on-scene", title: "On scene · SKS / staging", paragraphs: [
      "On scene: assigned SKS SUND.",
      "At staging: SUND on one handheld, the assigned staging group (e.g. KST) on the other.",
      "Groups → choose the talkgroup → Select.",
    ], links: [firstAmbulance, radioExercises] },
    { id: "assistance", title: "Police escort", paragraphs: [
      "Request through AMK.",
      "Groups → choose the assigned escort group (ASS SKS / SKS ISL) → Select.",
    ], links: [escort] },
  ],
};

const lawEn: FieldReference = {
  id: "law",
  title: "Legislation",
  note: "Quick reference to Danish law. Follow current regional instructions and check uncertainties with AMK or the responsible doctor.",
  sections: [
    { id: "emergency", title: "Immediate need for treatment · § 19", paragraphs: [
      "If a patient lacks capacity to consent or is under 15, treatment may start or continue without consent when needed immediately for survival, a better chance of longer-term survival, or a substantially better treatment outcome.",
      "Section 19 does not authorize overriding a refusal by a patient who has capacity to consent.",
    ], links: lawDa.sections[0].links },
    { id: "consent", title: "Informed consent · §§ 15–16", paragraphs: ["Explain the proposed treatment, alternatives and relevant risks in plain language. Treatment generally requires informed consent, which can be withdrawn."], links: lawDa.sections[1].links },
    { id: "teen", title: "Ages 15–17 · § 17", paragraphs: ["The young person normally consents personally. The holder of parental responsibility is generally informed and involved. If an individual assessment finds the young person cannot understand the consequences, that holder may consent."], links: lawDa.sections[2].links },
    { id: "under15", title: "Under 15 · Somatic care · § 20", paragraphs: ["The holder of parental responsibility generally consents. Inform and involve the child as far as they can understand, unless doing so could harm them. See § 19 for immediate treatment."], links: lawDa.sections[3].links },
    { id: "reporting", title: "Enhanced duty to report · Barnets lov", paragraphs: [
      "Professionals must report when they know or have reason to believe a child or young person under 18 may need special support or has experienced abuse. Section 133 also covers certain circumstances before birth and concerning unauthorized school absence. Section 135 is the general reporting duty.",
      "Report concrete observations and statements to the child’s municipality. Confirm the municipality; scene GPS is not enough. Follow local instructions for immediate danger. The municipality has 24 hours after receipt to assess urgent needs; that is not a waiting period for you.",
    ], links: [{ label: "Find the municipality and reporting form · Borger.dk", url: municipality }, ...lawDa.sections[4].links.slice(1)] },
    { id: "psychiatry", title: "Psychiatry Act · Yellow and red forms", paragraphs: [
      "Seek voluntary cooperation first and choose the least restrictive option. Involuntary admission under § 5 requires psychosis or an equivalent condition, and that it would be indefensible not to detain the person for treatment.",
      "Yellow: without admission, the outlook for recovery or substantial and decisive improvement would significantly worsen. Red: imminent and substantial danger to the patient or others.",
      "From the physician’s examination to admission: yellow forms as soon as possible, within 7 days; red forms within 24 hours, with immediate reception.",
      "A physician examines the patient and completes the certificate. Police decide on initiation and assist. The receiving senior physician decides whether the criteria are met; the ambulance crew does not. See § 1 for the special rules for children under 15.",
    ], links: lawDa.sections[5].links },
    { id: "necessity", title: "Necessity · § 14", paragraphs: [
      "This is about preventing threatened harm to people or property, not stopping an attack.",
      "For example, forcing a locked door may be justified if necessary to save someone in immediate danger and the damage is relatively minor compared with the harm averted. It is not a general power of entry.",
    ], links: lawDa.sections[6].links },
    { id: "self-defence", title: "Defence against attack · § 13", paragraphs: [
      "This is about stopping an ongoing or imminent unlawful attack, including against another person. The response must be necessary and must not clearly exceed what is defensible. It is not a general power to compel treatment or transport.",
    ], links: lawDa.sections[7].links },
  ],
};

export const fieldReferences = {
  da: { radio: radioDa, law: lawDa },
  en: { radio: radioEn, law: lawEn },
};
