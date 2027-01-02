# Mandskabsfordele

Kataloget er en del af den almindelige værktøjsliste. Liste og detaljer bruger samme adgangskontrol som de øvrige værktøjer. Udgaven indeholder ingen demoadgang, testsession, eksempelbutikker eller stemmefunktion. Der er ingen ændring i Portal. Den statiske webpakke og koden er offentligt læsbare. Hold al korrespondance, kontaktpersoner, dokumentation og ikke-godkendte aftaler uden for projektet.

## Grundlag for visning

- `confirmed` kræver bekræftede vilkår, tilladelse til visning og særskilt udgivelsesgodkendelse for filialen. En dato for bekræftelse angives kun, når den er kendt.
- Et bekræftet tilbud med en fremtidig startdato kan vises med **Kommende** og datoen på både listen og detaljesiden. Det gælder ikke før startdatoen i København. Ubekræftede og udløbne tilbud vises ikke. Siesta gælder fra 1. januar 2027 ved fremvisning af medarbejder-ID eller ved fremmøde i uniform; ingen takeaway-begrænsning er bekræftet.
- `crew-experienced` er en særskilt redaktionelt godkendt, gentagen førstehåndserfaring. Vis altid forbeholdet på både listen og detaljesiden. Den pågældende filial må hverken have positiv forhandlerbekræftelse, bekræftelsesdato eller stemmerevision. En afventende henvendelse eller et rygte er ikke tilstrækkeligt.
- `crew-reported` er en særskilt redaktionelt godkendt oplysning fra ambulancepersonale, ikke dokumenteret førstehåndserfaring hos redaktionen eller en aftale med forhandleren. Vis altid det særskilte forbehold på både liste og detaljeside; ingen positiv forhandlerbekræftelse, bekræftelsesdato, stemmerevision eller andre filialer må udledes. En afventende henvendelse eller et rygte giver ikke i sig selv denne godkendelse.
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
- Kolumbia, Damhustorvet 1, 2610 Rødovre: [officiel hjemmeside](https://kolumbia.dk/) og [officiel kontaktside](https://kolumbia.dk/kontakt/) angiver den konkrete adresse og telefon +45 31 44 71 44 (kontaktsidens postnummer er en fejl; filialens Rødovre-adresse er 2610). [Filialens bestillingsside](https://order.site/kolumbia/da/dnk/copenhagen/restaurant/kolumbia-damhustorvet-storefront) identificerer filialen, men dokumenterer ikke rabat ved onlinekøb. Oplyst 20 % ved køb i restauranten i uniform eller med medarbejder-ID; skriftlig bekræftelse, omfang og øvrige vilkår afventes. Den officielle [headerlogo-fil](https://kolumbia.dk/wp-content/uploads/2026/03/cropped-klogo.png) indeholder et illustreret portræt, så brug en neutral navneflise indtil passende logorettigheder er dokumenteret; ingen tredjepartsfoto eller uverificerede GPS-koordinater.

- Café Nanis, Finsensvej 18, 2000 Frederiksberg (kontrolleret 30. december 2026): [officiel hjemmeside](https://nanis.dk/) linker til caféens egne sociale profiler; [virksomhedsregistrering](https://www.proff.dk/firma/cafe-nanis/frederiksberg/restauranter-og-cafeer/GR9JP1I10KE) bekræfter adressen, og [kontaktoversigt](https://worldcafemap.com/en/denmark/frederiksberg/cafe-nanis-the-coffee-club) viser +45 24 76 22 02, samme nummer som caféens offentlige profil. Gratis kaffe tilbydes ifølge mandskabsoplysning typisk ved fremmøde i uniform; ingen garanti, skriftlig forhandlerbekræftelse eller andre vilkår antages. Neutral navneflise, ingen tredjepartsfoto eller uverificerede GPS-koordinater.

- Hillerød Smørrebrød (kontrolleret 2. januar 2027): [officiel kontaktside](https://www.hilleroedsmoerrebroed.dk/kontakt) angiver Frederiksværksgade 63, 3400 Hillerød, +45 48 26 66 13 samt åbningstiderne. [Menukort](https://www.hilleroedsmoerrebroed.dk/menukort) er den valgte offentlige hjemmeside; 20 % på menukortet ved fremvisning af gyldigt medarbejder-ID eller fremmøde i uniform, bekræftet 2. januar 2027. Neutral navneflise, ingen foto eller uverificeret GPS-position; ingen rabat ved onlinekøb eller levering antages.

- 7-Eleven – Nordsjællands Hospital (kontrolleret 2. januar 2027): [officiel butiksoversigt](https://7-eleven.dk/find-butik) angiver Dyrehavevej 29, 3400 Hillerød og normalt åbent alle dage 06:00–21:00. Personalerabat på udvalgte varer for sundhedspersonale i uniform ved fremvisning af medarbejder-ID, bekræftet mundtligt 2. januar 2027. Spørg i butikken om de aktuelle tilbud; ingen fast procent eller specificerede varer er bekræftet. Kun denne filial, neutral navneflise, intet offentligt filialtelefonnummer eller uverificeret GPS-punkt. Ingen rabat ved onlinekøb eller levering antages.

Link og telefon er offentlige kontaktveje, ikke en bekræftelse af onlinebestilling eller rabat via hjemmeside. Vis kun filialens kontrollerede telefonnummer. Kritiske vilkår er uændrede. Korttjenesten vælges ved første tryk på adressen; appen kan huske udelukkende det valgte navn lokalt på enheden. Foretrukken kortapp på OS-niveau kan ikke aflæses sikkert i en PWA. Brugeren kan skifte korttjeneste; appen sender kun destinationsadressen til den valgte korttjeneste ved tryk.


## Visuel identifikation kontrolleret 29. december 2026

- McDonald’s: den geometriske Golden Arches-vektor fra [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:McDonald%27s_Golden_Arches.svg), filrevision 2. september 2024, erklæret public domain (PD-textlogo). [Original SVG](https://upload.wikimedia.org/wikipedia/commons/3/36/McDonald%27s_Golden_Arches.svg). Koden gengiver den samme path, viewBox og farve, uden ekstern indlæsning. Varemærket bruges kun deskriptivt til identifikation af den konkrete restaurant, ikke som sponsor- eller partnerskabslogo; se [Varemærkelovens § 10](https://vmguidelines.dkpto.dk/love-og-regler-med-tilknyttede-artikler/varemaerkeloven-%28lbk-nr-88-af-29012019%29/kapitel-1-b-begraensninger-i-et-varemaerkes-retsvirkninger/vml--10.aspx). Forbehold om rabatterfaring og manglende skriftlig bekræftelse står fortsat på kort og detaljeside. Native fallback er navnetekst, ikke en ændret kopi af logoet.
- Café Nims: [officiel hjemmeside](https://cafenims.dk/) bruger [det grønne tekst-ordmærke](https://cafenims.dk/wp-content/uploads/2026/10/dark-logo.svg), kun navnets håndskrift, DANSK MAD og to enkle linjer. Det lokalt lagrede PNG bevarer mærkets farve og form ved at anvende den oprindelige SVG-maske (#00483B); transparente ydermargener og indlejrede metadata er fjernet, og billedet er skaleret proportionelt til 360×152. Kilde-SHA256: `e3390c42ff6109d23d470ca162818863c1cbb123e5c8e8bc0e9c01960a240876`; lokal SHA256: `fd1a028ac899e8ca6ed4916941838e151e26a942712410b96c4f58533aa859a7`.
- Kenneths Bageri: [officiel hjemmeside](https://www.kennethsbageri.dk/) bruger [sort tekst-ordmærke](https://www.kennethsbageri.dk/wp-content/uploads/2023/12/kennethsbageri_logo.png), udelukkende firmanavn og BAGERI. Det lokale PNG er skaleret proportionelt til 360×104 uden transparente ydermargener eller indlejrede metadata. Kilde-SHA256: `0d739c2c63274162b2945fa625731aa3029abc9824d9d748deb446bc1cbc05e1`; lokal SHA256: `86576bdc696974409b2a0c0b6244fef2d7c6333866490f120dec078e7a4dff24`.
- Der er ikke fundet særskilte billedlicenser for de to tekst-ordmærker. De bruges i små, uændrede, proportionelle fliser udelukkende til deskriptiv identifikation af de to virksomheder, som har accepteret optagelse i oversigten. Ingen sponsor- eller partnerskabspåstand; ingen brug af fotografier eller kunstneriske illustrationer. Det er en konkret begrænset, nominativ anvendelse efter VML §10, ikke en påstand om en generel billedlicens.
- Siesta: det aktuelle [cirkulære logo](https://restaurantsiesta.dk/wp-content/uploads/cropped-siesta-logo-2.png) indeholder detaljeret flammegrafik. Også [det alternative ur-logo](https://restaurantsiesta.dk/wp-content/uploads/Siesta-glostrup-logo.png) kombinerer tekst med kreativ grafik. Begge filialers officielle sider, menu og offentlige mediebibliotek viste ikke en selvstændig enkel ordmærkevariant; ingen klar genbrugsret fundet. Indtil tilladelse er på plads bruges neutral systemtekst SIESTA, ikke et udklip eller en omtegning af deres logo.
- Fotos kan som hidtil registreres i `photos.ts` efter dokumenteret ret til offentlig distribution. Et godkendt foto har prioritet; ved fejl vises ordmærke/neutral tekst, og ved fejl i et ordmærke vises neutral tekst. Alle billeder er lokale; ingen hotlink til tredjeparter.
