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
const firstAmbulance = { label: "SINE-håndbogen · Første ambulance, s. 45–46", url: "https://sikkerhedsnet.dk/media/j42neboc/hndbog-i-sine-20-web.pdf#page=45" };
const escort = { label: "SINE-netskitse · Ambulance med politieskorte", url: "https://sikkerhedsnet.dk/media/owwlqeqh/netskitse-sund-ambulance-med-politieskorte.pdf" };

const radioDa: FieldReference = {
  id: "radio",
  title: "Radiobrug",
  note: "Følg AMK’s anvisning og den meldte sambandsplan. Sepura-genveje og gruppeindeks afhænger af radioens opsætning.",
  sections: [
    { id: "amk", title: "Daglig drift / AMK", paragraphs: [
      "Sepura (SC21): Groups → tast det oplyste gruppeindeks → Select / Vælg. Tjek gruppenavnet på skærmen. Kan den ikke findes i mappen, så se i All / Alle, hvis mappen findes.",
      "Hurtigvalg: Brug den programmerede Quick Group-tast, hvis den findes, og tjek gruppenavnet. Kender du ikke indekset eller genvejen, så få det bekræftet hos AMK.",
    ], links: [sepura, refas] },
    { id: "incident", title: "Større hændelse / SKS", paragraphs: [
      "Første ambulance, fremkørsel: Netskitsen skelner mellem egen AMK-gruppe, Default SKS eller tildelt SKS ISL, og tildelt SKS SUND. Følg sambandsplanen for, hvad du skal lytte på eller kalde på.",
      "På stedet: Ambulancer bruger SUND på det tildelte SKS. Skift på Sepura via Groups → anvist gruppeindeks → Select / Vælg, og tjek at displayet viser det tildelte SKS og den rigtige talegruppe. Følg særskilt besked om ISL, KST eller opmarch.",
    ], links: [firstAmbulance, refas, refil] },
    { id: "assistance", title: "Eskorte / assistance", paragraphs: [
      "Bed om politieskorte via Regionens Vagtcentral (AMK). Politiet beslutter, om der gives eskorte, og anviser mødested og rute.",
      "Hav klar: køretøjstype og funktion · hospital og afdeling · ønsket kontaktpunkt og forventet ankomst som klokkeslæt · ambulancens mobilnr. eller radioens ISSI.",
      "Brug den talegruppe, der meldes til netop din eskorte. Den nationale netskitse viser ét tildelt ASS SKS 3XX. Groups → anvist gruppeindeks → Select / Vælg → tjek gruppenavnet. Ingen fast kanal.",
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
  note: "Follow AMK directions and the assigned communications plan. Sepura shortcuts and group indexes depend on the radio configuration.",
  sections: [
    { id: "amk", title: "Routine use / AMK", paragraphs: [
      "Sepura (SC21): Groups → enter the assigned group index → Select. Check the group name on the display. If the group is not in the current folder, try All if available.",
      "Use the programmed Quick Group key if available and check the displayed group. Ask AMK if you do not know the index or shortcut.",
    ], links: [sepura, refas] },
    { id: "incident", title: "Major incident / SKS", paragraphs: [
      "First ambulance, en route: the diagram distinguishes the unit’s own AMK group, default SKS or assigned ISL, and assigned SUND. Follow the plan for which groups to monitor or call.",
      "On scene: ambulances use SUND on the assigned SKS. On Sepura, use Groups → assigned group index → Select. Verify the SKS and talkgroup shown on the display. Follow separate instructions for ISL, the command post or staging.",
    ], links: [firstAmbulance, refas, refil] },
    { id: "assistance", title: "Escort / assistance", paragraphs: [
      "Request a police escort through regional dispatch (AMK). Police decide whether to provide it and assign the meeting point and route.",
      "Have ready: vehicle type and role · destination hospital and department · requested meeting point and expected clock time · ambulance mobile number or radio ISSI.",
      "Use the group assigned to this escort. The national diagram shows one assigned ASS SKS 3XX. Groups → assigned group index → Select → check the displayed group. There is no standing channel.",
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
