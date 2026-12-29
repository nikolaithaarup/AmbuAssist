import type { Area, Branch, Business, Language } from "./directory";

// All names, streets, conditions and map points below are synthetic.
// Never feed this file to the approved catalogue or a map provider.
export function demoBusinesses(lang: Language): Business[] {
  const tr = (da: string, en: string) => (lang === "da" ? da : en);
  const place = (area: Area, street: string, latitude: number, longitude: number) => ({
    id: "demo-branch-" + area,
    area,
    address: street,
    point: { latitude, longitude, verified: false },
    confirmedOn: "2026-12-01",
  });
  const counter = tr("Privat køb i butikken", "Private in-store purchase");
  const takeaway = tr("Privat køb til afhentning", "Private purchase for collection");
  const staffId = {
    claimHint: tr("Vis medarbejder-ID", "Show employee ID"),
    instructions: tr(
      "Vis dit gyldige medarbejder-ID, når du bestiller.",
      "Show a valid employee ID when ordering.",
    ),
  };
  const uniform = {
    claimHint: tr("Kom i uniform", "Wear your uniform"),
    instructions: tr(
      "Kom i uniform, og bed om rabatten, før du betaler.",
      "Wear your uniform and ask for the discount before paying.",
    ),
  };
  const coffee: Branch = {
    ...place("ballerup", "Vagtstrøget 4, 2750 Ballerup", 55.731, 12.36),
    offer: tr("20 % på varme drikke", "20% off hot drinks"),
    scope: tr("Kaffe, te og varm kakao i alle størrelser.", "Coffee, tea and hot chocolate in all sizes."),
    ...staffId,
    purchase: counter,
    restrictions: tr("Gælder ikke menuer eller andre tilbud.", "Excludes meal deals and special offers."),
    hours: tr("Man–fre 06–18 · Lør–søn 08–16", "Mon–Fri 06–18 · Sat–Sun 08–16"),
  };
  return [
    {
      id: "demo-kaffevagt",
      name: "Kaffevagt 42",
      categories: ["coffee", "cafe"],
      branches: [
        coffee,
        {
          ...place("rh", "Pauseallé 42, 2100 København Ø", 55.694, 12.567),
          offer: tr("10 kr. på filterkaffe", "DKK 10 off filter coffee"),
          scope: tr(
            "Spar 10 kr. på en stor filterkaffe to-go.",
            "Save DKK 10 on a large filter coffee to go.",
          ),
          purchase: takeaway,
          ...uniform,
          startsOn: "2026-12-01",
          endsOn: "2027-12-31",
          hours: tr("Alle dage 07–20", "Daily 07–20"),
        },
      ],
    },
    {
      id: "demo-pita",
      name: "Pitabrødristeren",
      categories: ["kebab", "burger"],
      branches: [
        {
          ...place("hvidovre", "Vagttorvet 8, 2650 Hvidovre", 55.642, 12.462),
          offer: tr("15 kr. på en dürüm-menu", "DKK 15 off a dürüm meal"),
          scope: tr(
            "Vælg en rulle med kebab, kylling eller falafel, pommes frites og en lille sodavand.",
            "A kebab, chicken or falafel wrap with fries and a small soft drink.",
          ),
          purchase: takeaway,
          ...uniform,
          restrictions: tr("Kun ved bestilling i butikken.", "Order in store only."),
        },
      ],
    },
    {
      id: "demo-natbid",
      name: "Natbid 07",
      categories: ["pizza"],
      branches: [
        {
          ...place("frederiksberg", "Natvagtsvej 7, 2000 Frederiksberg", 55.68, 12.52),
          offer: tr("10 % på pizza", "10% off pizza"),
          scope: tr(
            "Alle pizzaer i almindelig størrelse. Drikkevarer og ekstra fyld er undtaget.",
            "All regular pizzas. Drinks and extra toppings excluded.",
          ),
          ...staffId,
          purchase: takeaway,
          hours: tr("Tir–søn 16–02", "Tue–Sun 16–02"),
        },
      ],
    },
    {
      id: "demo-grill",
      name: "Grillstuen 112",
      categories: ["burger"],
      branches: [
        {
          ...place("herlev", "Frokoststien 11, 2730 Herlev", 55.725, 12.442),
          offer: tr("20 % på burgere", "20% off burgers"),
          scope: tr(
            "Alle burgere, også vegetar. Tilbehør koster fuld pris.",
            "All burgers including vegetarian. Sides are full price.",
          ),
          ...uniform,
          purchase: counter,
        },
      ],
    },
    {
      id: "demo-dej",
      name: "Dej & Døgnvagt",
      categories: ["coffee"],
      branches: [
        {
          ...place("bispebjerg", "Morgenstien 9, 2400 København NV", 55.713, 12.54),
          offer: tr("Gratis croissant med kaffe", "Free croissant with coffee"),
          scope: tr(
            "Få en klassisk croissant, når du køber en stor kaffe.",
            "Get a classic croissant with a large coffee.",
          ),
          ...staffId,
          purchase: counter,
          restrictions: tr("Én pr. person pr. dag.", "One per person per day."),
        },
      ],
    },
    {
      id: "demo-mad",
      name: "Mellemvagten",
      categories: ["cafe"],
      branches: [
        {
          ...place("glostrup", "Pausepladsen 3, 2600 Glostrup", 55.669, 12.39),
          offer: tr("15 % på frokost", "15% off lunch"),
          scope: tr(
            "Frokostkortet på hverdage kl. 11–14. Drikkevarer er undtaget.",
            "Lunch menu on weekdays 11–14. Drinks excluded.",
          ),
          ...staffId,
          purchase: tr("Privat køb i restauranten", "Private dine-in purchase"),
        },
      ],
    },
    {
      id: "demo-gront",
      name: "Grønt på Farten",
      categories: ["other"],
      branches: [
        {
          ...place("amager", "Skiftepassagen 5, 2300 København S", 55.652, 12.61),
          offer: tr("10 % på salater", "10% off salads"),
          scope: tr("Alle færdige salater i køledisken.", "All ready-made chilled salads."),
          ...uniform,
          purchase: takeaway,
        },
      ],
    },
    {
      id: "demo-stenovn",
      name: "Stenovn 24",
      categories: ["pizza", "kebab"],
      branches: [
        {
          ...place("taastrup", "Udrykningsvej 24, 2630 Taastrup", 55.65, 12.3),
          offer: tr("Gratis drik med din menu", "Free drink with a meal"),
          scope: tr(
            "En lille vand eller sodavand med pizza- eller kebabmenu.",
            "Small water or soft drink with a pizza or kebab meal.",
          ),
          ...staffId,
          purchase: counter,
        },
      ],
    },
  ];
}
