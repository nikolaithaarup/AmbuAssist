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
const refas = { label: "REFAS · SINE", url: "https://sikkerhedsnet.dk/retningslinjer/refas/" };
const refil = { label: "REFIL · Indsatsledelse", url: "https://www.brs.dk/da/nyheder-og-publikationer/publikationer2/alle-publikationer/2023/refil-2023/" };
const childConsent = "https://stps.dk/sundhedsfaglig/ansvar-og-retningslinjer/patienters-retsstilling/informeret-samtykke/boern-og-unge";
const reportingGuidance = "https://www.ast.dk/er-du-bekymret-for-et-barn-eller-en-ung";
const municipality = "https://www.borger.dk/familie-og-boern/udsatte-boern-og-unge/boern-i-mistrivsel";

const radioDa: FieldReference = {
  id: "radio",
  title: "Radiobrug",
  note: "Følg den aktuelle sambandsplan og AMK’s anvisning. Lokale talegruppenavne er ikke angivet her.",
  sections: [
    { id: "amk", title: "Daglig drift / AMK", paragraphs: [
      "Brug den AMK-talegruppe, du er anvist. Få den bekræftet hos AMK, hvis du er i tvivl.",
    ], links: [refas] },
    { id: "incident", title: "Større hændelse / SKS", paragraphs: [
      "Følg den meldte sambandsplan. Ambulancer bruger SUND på det tildelte skadestedssæt (SKS); ISL er til indsatsledelsen. Følg en evt. særskilt melding om KST eller opmarch.",
    ], links: [refas, refil] },
    { id: "assistance", title: "Eskorte / assistance", paragraphs: [
      "Brug den assistance-talegruppe, der er meldt til opgaven. Bekræft den med de andre enheder før start; spørg AMK, hvis ingen er meldt.",
    ], links: [refas] },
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
      "Som fagperson: Underret ved kendskab til eller grund til at antage, at et barn kan have behov for særlig støtte eller er udsat for overgreb. § 133 omfatter også visse forhold før fødslen og bekymrende ulovligt skolefravær. § 135 er den almindelige underretningspligt.",
      "Underret barnets kommune med konkrete observationer og udsagn. Bekræft kommunen; skadestedets GPS er ikke nok. Følg lokal instruks ved akut fare. Kommunens frist på 24 timer er til at vurdere akut behov efter modtagelsen, ikke en ventefrist for dig.",
    ], links: [{ label: "Vælg kommune og find underretning · Borger.dk", url: municipality }, { label: "Barnets lov · §§ 133, 135 og 136", url: children }, { label: "Ankestyrelsen · Underretning", url: reportingGuidance }] },
    { id: "psychiatry", title: "Psykiatriloven · Gule og røde papirer", paragraphs: [
      "Søg frivillig medvirken først og vælg mindst indgribende mulighed. Tvangsindlæggelse efter § 5 forudsætter sindssygdom eller en ganske ligestillet tilstand, og at det er uforsvarligt ikke at frihedsberøve med henblik på behandling.",
      "Gule: Uden indlæggelse forringes udsigten til helbredelse eller til en betydelig og afgørende bedring væsentligt. Røde: Nærliggende og væsentlig fare for patienten selv eller andre.",
      "Lægen undersøger og udfærdiger erklæringen. Politiet iværksætter og bistår. Modtagende overlæge afgør, om betingelserne er opfyldt. Det er ikke ambulancens afgørelse. Se særreglerne for børn under 15 i § 1.",
    ], links: [{ label: "Psykiatriloven · § 1 og §§ 4–9", url: psychiatry }] },
    { id: "necessity", title: "Nødret og nødværge · §§ 13–14", paragraphs: [
      "Nødret: Nødvendig afværgelse af truende skade på person eller gods, hvor lovovertrædelsen er af forholdsvis underordnet betydning.",
      "Nødværge: Nødvendig afværgelse af et påbegyndt eller overhængende uretmæssigt angreb, uden at gå åbenbart ud over det forsvarlige. Ingen af delene giver i sig selv en generel ret til tvang, behandling eller transport.",
    ], links: [{ label: "Straffeloven · §§ 13–14", url: criminal }] },
  ],
};

const radioEn: FieldReference = {
  id: "radio",
  title: "Radio use",
  note: "Follow the current communications plan and AMK directions. Local talkgroup names are not listed here.",
  sections: [
    { id: "amk", title: "Routine use / AMK", paragraphs: ["Use the AMK talkgroup assigned to you. Ask AMK to confirm if unsure."], links: [refas] },
    { id: "incident", title: "Major incident / SKS", paragraphs: ["Follow the assigned communications plan. Ambulances use SUND on the assigned incident set (SKS); ISL is for incident command. Follow any separate message about command post or staging."], links: [refas, refil] },
    { id: "assistance", title: "Escort / assistance", paragraphs: ["Use the assistance talkgroup assigned to the task. Confirm it with the other units before starting; ask AMK if no group has been assigned."], links: [refas] },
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
      "Professionals must report when they know or have reason to believe a child may need special support or is being abused. Section 133 also covers certain circumstances before birth and concerning unauthorized school absence. Section 135 is the general reporting duty.",
      "Report concrete observations and statements to the child’s municipality. Confirm the municipality; scene GPS is not enough. Follow local instructions for immediate danger. The municipality has 24 hours after receipt to assess urgent needs; that is not a waiting period for you.",
    ], links: [{ label: "Find the municipality and reporting form · Borger.dk", url: municipality }, ...lawDa.sections[4].links.slice(1)] },
    { id: "psychiatry", title: "Psychiatry Act · Yellow and red forms", paragraphs: [
      "Seek voluntary cooperation first and choose the least restrictive option. Involuntary admission under § 5 requires mental illness or a strictly equivalent condition, and that it would be indefensible not to detain the person for treatment.",
      "Yellow: without admission, the outlook for recovery or substantial and decisive improvement would significantly worsen. Red: imminent and substantial danger to the patient or others.",
      "A physician examines the patient and completes the certificate. Police initiate and assist. The receiving senior physician decides whether the criteria are met; the ambulance crew does not. See § 1 for the special rules for children under 15.",
    ], links: lawDa.sections[5].links },
    { id: "necessity", title: "Necessity and self-defence · §§ 13–14", paragraphs: [
      "Necessity: a necessary act to avert threatened harm to people or property, where the offence is relatively minor in comparison.",
      "Self-defence: necessary action against an ongoing or imminent unlawful attack, without clearly exceeding what is defensible. Neither is a general power to compel, treat or transport.",
    ], links: lawDa.sections[6].links },
  ],
};

export const fieldReferences = {
  da: { radio: radioDa, law: lawDa },
  en: { radio: radioEn, law: lawEn },
};
