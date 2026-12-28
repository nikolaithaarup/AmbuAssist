# Mandskabsfordele

## Når et sted svarer

Bed din assistent om at opdatere den private **Mandskabsfordele.html** i dit bibliotek med de seneste svar. Du kan fx skrive “Opdatér den private liste med nye svar om mandskabsfordele, og vis mig ændringerne uden at udgive noget.” Aftalerne gennemgås på anmodning. Der er ingen automatisk mailovervågning.

### Hvis du selv vil redigere

1. Åbn den seneste private HTML-fil i en browser. Vælg et sted eller opret et nyt. Behold samme id ved ændringer, og registrér hver deltagende filial for sig.
2. Notér en kort intern reference til dokumentationen, og gem selve aftalen separat. Tjek filial, købsform, rabat, betingelser og tilladelse. Udelad åbningstider, datoer og koordinater, hvis de ikke kan bekræftes.
3. Vælg **Gem arbejdsfil** for at gemme dine egne ændringer som privat JSON. **Flet arbejdsfil** bevarer udeladte steder og filialer. Du skal aktivt vælge, hvilke konflikter der skal overskrive eksisterende oplysninger. Send gerne den private fil til din assistent til fletning. Hold HTML og arbejdsfiler uden for projektmappen.

### Når du har godkendt udgivelse

Markér kun **Godkend filialen til udgivelse** på de filialer, der skal tilføjes eller rettes. Vælg **Gennemse ændringer**, kontrollér al tekst, og vælg **Hent ændringer**. Godkendelser følger ikke med en privat sikkerhedskopi. Filen `crew-perks-updates.json` kan ikke fjerne eksisterende tilbud. Den skal aldrig erstatte `published.json` direkte.

En udvikler eller din assistent kan afprøve ændringer lokalt med følgende kommandoer. De viser det forventede antal steder og filialer. Tilføj først `--write` efter gennemgang for at ændre den lokale fil. Ingen af kommandoerne uploader noget.

```sh
npm run perks:update -- /sti/til/crew-perks-updates.json
npm run perks:update -- --withdraw filial-id
```

En rettelse til fælles navn, hjemmeside eller kategorier kræver gennemgang af alle stedets filialer. Tilbagetrækning kræver en separat beslutning og det præcise filial-id. Markér også aftalen i den private liste. En tom fil, private felter, dubletter, manglende godkendelser og en ukendt filial ved tilbagetrækning afvises.

Gennemgå differencen for `src/features/perks/published.json` og kør test før en godkendt udgivelse. Upload til GitHub gør indholdet offentligt, også på en reviewgren. Hold den fiktive gren fri for rigtige aftaler og fotos. Datoer gælder til og med den angivne dag i København. Appen kontrollerer datoerne ved midnat og ved genoptagelse. En tilbagetrækning uden slutdato kræver en opdateret appversion.

## Data og adgang

Den private editor holder kladder, afventende svar, bekræftede, udløbne og tilbagetrukne aftaler adskilt. Kun bekræftede, kontrollerede, gyldige filialer med visningstilladelse og særskilt udgivelsesgodkendelse kan eksporteres. Et nyt sted og en ny filial får hver sit faste id. Genbrug samme post, når du ændrer et tilbud. Statusserne **Takket nej** og **Ikke leveret** bruges kun privat.

Den offentlige fil er en liste af steder med hver sin liste af filialer. Appen og testene anvender samme skema i `src/features/perks/directory.ts`. Afviste data må heller ikke kunne åbnes via et direkte link. En ugyldig fil, ukendte felter eller dublerede id'er lukker kataloget. Interne referencer og noter udelades ved eksport. Gennemgå altid fritekst manuelt inden udgivelse.

Den normale visning ligger under `/tools/crew-perks` med AmbuAssists eksisterende adgangskontrol. Kun webpreviewet fra `preview/crew-perks` viser eksempler og tilbyder `/crew-demo` uden Portal-login. Eksempelvisningen indeholder kun fiktive data. QR-eksemplet kan åbnes nederst hos Kaffevagt 42 og giver ingen rabat. Kortsøgningen i demoen bruger kun områdets navn.

**Nær mig** beder én gang om en position ved tryk. Afstande i luftlinje beregnes lokalt og afrundes til 0,1 km. Ved en usikkerhed over 1 km skal man prøve igen eller vælge et område. Kun bekræftede butikspunkter giver afstande i den rigtige oversigt. Adresser uden punkter vises til sidst ved afstandssortering. Ingen lokationssporing, medarbejder-ID-felt eller analyse af besøg i kataloget. Ved valg af korttjeneste sendes kun destinationen til den valgte tjeneste. Kontakt bruger appens eksisterende mailadresse.

## Billeder og rettigheder

De seks billeder i `assets/perks/` er originale AI-genererede illustrationer af mad og drikke. Demoen bruger altid illustrationer. Ved et rigtigt foto skal du først kontrollere, at tilladelsen dækker den offentlige kode, appen og kreditering på detaljesiden. Gem dokumentationen privat. Brug en lille, kvadratisk WebP-fil uden EXIF-data i `assets/perks/`. Hent ikke billeder fra kort, sociale medier eller bestillingssider.

Tilføj fotoet i `photos` i `src/features/perks/photos.ts` med stedets og filialens faste id'er. Brug den aftalte offentlige kreditering og licens. Eksemplet bruger pladsholdere.

```ts
"sted-id": {
  branches: {
    "filial-id": {
      asset: require("../../../assets/perks/filial-id.webp"),
      rightsVerified: true,
      credit: "Offentlig kreditering",
      licence: "Licens eller tilladelse",
    },
  },
},
```

Et fælles foto kan stå i `shared` på samme niveau som `branches`, hvis det må bruges for alle filialer. Appen prøver først filialens foto, dernæst et fælles foto, en tydeligt mærket illustration og til sidst et ikon. Fjern både posten og billedfilen ved ophør af brugsretten.

## Lokal test

Brug Node 22 eller nyere og projektets almindelige installation. Browserprøverne bruger Playwright som i CI.

```sh
npm ci
npm test -- --runInBand
npm run typecheck
EXPO_PUBLIC_CREW_PERKS_DEMO=1 EXPO_PUBLIC_APP_ORIGIN=http://127.0.0.1:4173 npm run web:export
npm install --no-save --package-lock=false playwright@1.56.1
npx playwright install chromium
node scripts/testBrowserAudit.mjs
```

Udelad demo-flaget for at afprøve en renset fil i den beskyttede visning. Vercels eksport slår altid demoen fra i produktion. Ingen ændring af Firestore-regler, roller eller portaltilladelser er nødvendig.
