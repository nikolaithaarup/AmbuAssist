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

const sepura = { label: "Sepura SC21 · Talkgroup selection / Quick Groups", url: "https://fccid.io/XX6SC2124W/User-Manual/MOD-17-2158-User-Guide-SC21-Series-v7-0-5322595" };
const firstAmbulance = { label: "SINE-håndbogen · Første ambulance, s. 45–46", url: "https://sikkerhedsnet.dk/-/media/mediefiler/sikkerhedsnet/dokumenter/undervisning/hndbog-i-sine-20-web.pdf#page=45" };
const radioExercises = { label: "CFB · SINE-radioøvelser, øvelse 11", url: "https://sikkerhedsnet.dk/-/media/mediefiler/sikkerhedsnet/dokumenter/undervisning/oevelseskatalog-sundhedsberedskab.pdf#page=8" };
const escort = { label: "SINE-netskitse · Ambulance med politieskorte", url: "https://sikkerhedsnet.dk/media/owwlqeqh/netskitse-sund-ambulance-med-politieskorte.pdf" };

const radioDa: FieldReference = {
  id: "radio",
  title: "Radiobrug",
  note: "Brug den meldte sambandsplan. Tjek altid gruppenavnet på displayet inden opkald.",
  sections: [
    { id: "incident", title: "Fremkørsel · Første ambulance", paragraphs: [
      "Ved tildelt SKS og midlertidig taktisk ledelse: Én håndradio på SKS XXX ISL til indsatsledelsen. Én på SKS XXX SUND til sundhedsberedskabet.",
      "Behold AMK-forbindelsen på vognradioen. Intet SKS tildelt endnu? Brug den anviste lokale Default ISL.",
      "Sepura: Groups → vælg den meldte gruppe, eller tast dens bekræftede indeks → Select / Vælg.",
    ], links: [firstAmbulance, refas, refil] },
    { id: "on-scene", title: "På stedet · SKS eller opmarch", paragraphs: [
      "Almindelig ambulance: Brug SUND på det tildelte SKS. Brug kun ISL, hvis din rolle kræver det og sambandsplanen anviser det.",
      "Meldes KST som opmarchgruppe: Én håndradio på tildelt SKS SUND, én på tildelt SKS KST. Følg en anden opmarchgruppe, hvis den meldes.",
    ], links: [firstAmbulance, radioExercises, refas] },
    { id: "amk", title: "AMK · Skift talegruppe", paragraphs: [
      "Sepura SC21: Groups → tast det bekræftede gruppeindeks → Select / Vælg. Tjek, at displayet viser den AMK-gruppe, du fik meldt.",
      "Eksempel på tastning: Hvis jeres lokale gruppekort angiver 8806 for AMK06, vælg Groups → 8806 → Select. Det er ikke en generel 88YY-regel. Ukendt indeks? Vælg gruppen på navn i Groups, eller få den bekræftet hos AMK.",
    ], links: [sepura] },
    { id: "assistance", title: "Eskorte / assistance", paragraphs: [
      "Bed om politieskorte via AMK. Oplys køretøjstype og funktion, hospital og afdeling, ønsket mødested, ankomst som klokkeslæt og mobilnr. eller radioens ISSI. Politiet melder mødested og rute.",
      "Vælg den meldte eskortetalegruppe i Groups → Select / Vælg. Netskitsen viser ASS SKS 3XX som eksempel, ikke som fast kanal. Afklar gruppen med AMK, hvis den ikke er meldt.",
    ], links: [escort, refas] },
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
  note: "Follow the assigned communications plan. Always check the group shown on the display before calling.",
  sections: [
    { id: "incident", title: "En route · First ambulance", paragraphs: [
      "If assigned an SKS while temporarily leading the response: one handheld on SKS XXX ISL for incident command, one on SKS XXX SUND for health crews.",
      "Keep AMK contact on the vehicle radio. No SKS assigned yet? Use the directed local default ISL group.",
      "Sepura: Groups → choose the assigned group, or enter its confirmed index → Select.",
    ], links: [firstAmbulance, refas, refil] },
    { id: "on-scene", title: "On scene · SKS or staging", paragraphs: [
      "Other ambulances: use SUND on the assigned SKS. Only use ISL if your role requires it and the communications plan calls for it.",
      "If KST is assigned for staging: one handheld on assigned SKS SUND, one on assigned SKS KST. Follow any other staging group if assigned.",
    ], links: [firstAmbulance, radioExercises, refas] },
    { id: "amk", title: "AMK · Change talkgroup", paragraphs: [
      "Sepura SC21: Groups → enter the confirmed group index → Select. Check that the display shows the AMK group you were assigned.",
      "Keying example: if your local group card lists 8806 for AMK06, choose Groups → 8806 → Select. This is not a general 88YY rule. If the index is unknown, choose by name in Groups or confirm with AMK.",
    ], links: [sepura] },
    { id: "assistance", title: "Escort / assistance", paragraphs: [
      "Request a police escort through AMK. Give vehicle type and role, hospital and department, preferred meeting point, arrival as a clock time, and mobile number or radio ISSI. Police assign the meeting point and route.",
      "Choose the assigned escort group in Groups → Select. The diagram shows ASS SKS 3XX as an example, not a standing channel. Check with AMK if no group was assigned.",
    ], links: [escort, refas] },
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
