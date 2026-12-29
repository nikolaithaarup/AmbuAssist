# Mandskabsfordele

Kataloget er en del af den almindelige værktøjsliste. Liste og detaljer bruger samme adgangskontrol som de øvrige værktøjer. Udgaven indeholder ingen demoadgang, testsession, eksempelbutikker eller stemmefunktion. Der er ingen ændring i Portal. Den statiske webpakke og koden er offentligt læsbare. Hold al korrespondance, kontaktpersoner, dokumentation og ikke-godkendte aftaler uden for projektet.

## Grundlag for visning

- `confirmed` kræver bekræftede vilkår, tilladelse til visning og særskilt udgivelsesgodkendelse for filialen. En dato for bekræftelse angives kun, når den er kendt.
- Et bekræftet tilbud med en fremtidig startdato kan vises med **Kommende** og datoen på både listen og detaljesiden. Det gælder ikke før startdatoen i København. Ubekræftede og udløbne tilbud vises ikke. Siesta gælder fra 1. januar 2027 ved fremvisning af medarbejder-ID eller ved fremmøde i uniform; ingen takeaway-begrænsning er bekræftet.
- `crew-experienced` er en særskilt redaktionelt godkendt, gentagen førstehåndserfaring. Vis altid forbeholdet på både listen og detaljesiden. Den pågældende filial må hverken have positiv forhandlerbekræftelse, bekræftelsesdato eller stemmerevision. En afventende henvendelse eller et rygte er ikke tilstrækkeligt.
- Ved en senere skriftlig aftale skal den konkrete filial gennemgås igen. Opdatér dens eksisterende id og brug kun de vilkår, som faktisk er aftalt.
- Billederne i `assets/perks` er de eksisterende kategoriillustrationer. De aktuelle virksomheder bruger i stedet små navnefliser eller det dokumenterede McDonald’s-symbol. Et foto kræver dokumenterede rettigheder til offentlig distribution, kilde og licens. Der er ingen registrerede fotos.

## Opdatering

Brug `ambuassist-perks-updates-v1` med `upserts` efter skemaet i [directory.ts](../src/features/perks/directory.ts). Brug samme id for hver virksomhed og et særskilt stabilt id for hver afdeling. Gennemgå hele virksomheden ved ændring af fælles felter. Kontrollér filen og differencen manuelt for private oplysninger og forbehold. Datoer følger København.

```sh
npm run perks:update -- /sti/til/udgivelse.json
npm run perks:update -- /sti/til/udgivelse.json --write
git diff -- src/features/perks/published.json
npm test -- --runInBand
npm run typecheck
npm run web:export
node scripts/testBrowserAudit.mjs
```

Første kommando er en prøve. Den anden skriver kun lokalt. En manglende filial i en opdatering betyder ingen ændring. Fjern en godkendt filial med `npm run perks:update -- --withdraw filial-id` og derefter med `--write` efter gennemgang. En tilbagetrækning når enhederne ved næste appopdatering. Kontroller også regressionstestene ved ændring af det godkendte udvalg. Opdateringsværktøjet beregner vilkårsrevisioner lokalt. Ingen data sendes til en stemmetjeneste.

## Adresser kontrolleret 29. december 2026

**Nær mig** foretager kun et enkelt opslag ved tryk. Afstande til adresserne beregnes lokalt i luftlinje og afrundes til 0,1 km. Ved manglende tilladelse, en usikkerhed over 1 km eller timeout er søgning og områdefilter stadig tilgængelige. Kortlinks indeholder kun destinationsadressen. Punkter er adressepunkter og angiver ikke den præcise indgang eller etagen.

- [Café Nims](https://cafenims.dk/) viser Banegårdspladsen 10 og linker til adressen.
- [Kenneths Bageri](https://www.kennethsbageri.dk/kontakt-os/) oplyser Hedeparken 13A og Islevbrovej 21. Det ældre rutevejledningslink til nr. 9 er fravalgt til fordel for [adressen 13A](https://www.boligsiden.dk/adresse/hedeparken-13a-2750-ballerup).
- Restaurant Siesta oplyser [Herlev Torv 26](https://restaurantsiesta.dk/siesta-herlev/kontakt/) og [Glostrup Shoppingcenter 102, 1. sal](https://restaurantsiesta.dk/siesta-glostrup/kontakt/). Afstand i Glostrup beregnes til [nr. 102](https://www.boligsiden.dk/adresse/glostrup-shoppingcenter-102-2600-glostrup).
- [McDonald’s](https://www.mcdonalds.com/dk/da-dk/location/hvidovre/hvidovre/kettevej-3/55.html) angiver Kettevej 3 og restaurantens position. Erfaringen gælder kun denne afdeling.

Adressekilderne dokumenterer placering. Rabatter og vilkår bygger på den særskilte gennemgang af de godkendte oplysninger.


## Offentlige kontaktoplysninger kontrolleret 29. december 2026

- Café Nims: [officiel hjemmeside](https://cafenims.dk/) · +45 40 54 01 55.
- Kenneths Bageri: [officiel kontaktside](https://www.kennethsbageri.dk/kontakt-os/) · Ballerup +45 44 97 80 55, Rødovre +45 44 24 00 44.
- Restaurant Siesta: [Herlev](https://restaurantsiesta.dk/siesta-herlev/kontakt/) · +45 53 87 57 85; [Glostrup](https://restaurantsiesta.dk/siesta-glostrup/kontakt/) · +45 43 45 34 84.
- McDonald's Hvidovre: [officiel restaurant-side](https://www.mcdonalds.com/dk/da-dk/location/hvidovre/hvidovre/kettevej-3/55.html); intet offentliggjort telefonnummer uden officiel bekræftelse.

Link og telefon er offentlige kontaktveje, ikke en bekræftelse af onlinebestilling eller rabat via hjemmeside. Vis kun filialens kontrollerede telefonnummer. Kritiske vilkår er uændrede. Korttjenesten vælges ved første tryk på adressen; appen kan huske udelukkende det valgte navn lokalt på enheden. Foretrukken kortapp på OS-niveau kan ikke aflæses sikkert i en PWA. Brugeren kan skifte korttjeneste; appen sender kun destinationsadressen til den valgte korttjeneste ved tryk.


## Visuel identifikation kontrolleret 29. december 2026

- McDonald’s: den geometriske Golden Arches-vektor fra [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:McDonald%27s_Golden_Arches.svg), filrevision 2. september 2024, erklæret public domain (PD-textlogo). [Original SVG](https://upload.wikimedia.org/wikipedia/commons/3/36/McDonald%27s_Golden_Arches.svg). Koden gengiver den samme path, viewBox og farve, uden ekstern indlæsning. Varemærket bruges kun deskriptivt til identifikation af den konkrete restaurant, ikke som sponsor- eller partnerskabslogo; se [Varemærkelovens § 10](https://vmguidelines.dkpto.dk/love-og-regler-med-tilknyttede-artikler/varemaerkeloven-%28lbk-nr-88-af-29012019%29/kapitel-1-b-begraensninger-i-et-varemaerkes-retsvirkninger/vml--10.aspx). Forbehold om rabatterfaring og manglende skriftlig bekræftelse står fortsat på kort og detaljeside. Native fallback er navnetekst, ikke en ændret kopi af logoet.
- Café Nims, Kenneths Bageri og Restaurant Siesta: egne, enkle systemtypografiske navnefliser (NIMS / KB / SIESTA). Der er ikke fremfundet klar tilladelse til at genbruge deres officielle fotos eller grafiske logoer. Fliserne er ikke deres logoer; ingen kopierede eller fiktive butiksfotos. Efter eventuel tilladelse kan en lokal, dokumenteret fotoasset registreres i `photos.ts` som før. Den har prioritet over navneflisen. Alle foto-fejl falder sikkert tilbage til identitet.
