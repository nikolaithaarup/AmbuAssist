# Mandskabsfordele

## Når et sted svarer

1. Åbn den private HTML-editor i en browser. Brug **Åbn arbejdsfil** til at hente din seneste private JSON-fil. Den oprindelige HTML-fil indeholder kun startoplysningerne.
2. Vælg et sted eller opret et nyt. Markér alle relevante kategorier. Tilføj en filial for hver adresse. Hver filial har sit eget tilbud, købsform, krav, undtagelser og datoer.
3. Gem en kort intern reference til dokumentationen, fx et aftalenummer. Opbevar selve aftalen separat. Undgå navne, mailadresser, citater og personoplysninger i de offentlige felter. Tjek tilladelse til visning og de præcise vilkår med stedet. Udelad åbningstider, datoer og koordinater, hvis de ikke kan bekræftes.
4. Brug **Gem arbejdsfil**. Gem den daterede fil privat og uden for projektmappen. Editorens ændringer gemmes først, når du downloader en ny kopi. Gem hverken arbejdsfilen eller HTML-editoren i GitHub.
5. Når udgivelse er aftalt, markér **Godkend filialen til udgivelse** for alle aktuelle filialer. Godkendelser nulstilles ved åbning af arbejdsfilen og ved ændringer. Vælg **Gennemse udgivelse**, kontrollér hele indholdet og hent `published.json`. Dette er en komplet erstatning. En tom liste fjerner alle tilbud ved næste udgivelse.
6. Send kun denne sidste fil til gennemgang. En godkendt ændring erstatter `src/features/perks/published.json` på en separat reviewgren. Kontrollér filen før den lægges i det offentlige repository. Selve uploaden til GitHub offentliggør filens indhold, også inden en lancering. Editorens knapper uploader ingenting.

Sæt en ophørt aftale til **Trukket tilbage** eller **Udløbet**, og gentag eksport og udgivelse. Datoer gælder til og med den angivne dag i København. Appen kontrollerer datoerne ved midnat og ved genoptagelse. En tilbagetrækning uden slutdato kræver en opdateret appversion. Der er ingen server, som straks kan ændre en installeret offlinekopi.

## Data og adgang

Den private editor holder kladder, afventende svar, bekræftede, udløbne og tilbagetrukne aftaler adskilt. Kun bekræftede, kontrollerede, gyldige filialer med visningstilladelse og særskilt udgivelsesgodkendelse kan eksporteres. Et nyt sted og en ny filial får hver sit faste id. Genbrug samme post, når du ændrer et tilbud. Redigér kun den private arbejdsfil i editoren.

Den offentlige fil er en liste af steder med hver sin liste af filialer. Appen og testene anvender samme skema i `src/features/perks/directory.ts`. Afviste data må heller ikke kunne åbnes via et direkte link. En ugyldig fil, ukendte felter eller dublerede id'er lukker kataloget. Interne referencer og noter udelades ved eksport. Gennemgå altid fritekst manuelt inden udgivelse.

Den normale visning ligger under `/tools/crew-perks` med AmbuAssists eksisterende adgangskontrol. Kun webpreviewet fra `preview/crew-perks` viser eksempler og tilbyder `/crew-demo` uden Portal-login. Eksempelvisningen indeholder kun fiktive data. QR-eksemplet kan åbnes nederst hos Kaffevagt 42 og giver ingen rabat. Kortsøgningen i demoen bruger kun områdets navn.

**Nær mig** beder én gang om en position ved tryk. Afstande i luftlinje beregnes lokalt og afrundes til 0,1 km. Ved en usikkerhed over 1 km skal man prøve igen eller vælge et område. Kun bekræftede butikspunkter giver afstande i den rigtige oversigt. Adresser uden punkter vises til sidst ved afstandssortering. Ingen lokationssporing, medarbejder-ID-felt eller analyse af besøg i kataloget. Ved valg af korttjeneste sendes kun destinationen til den valgte tjeneste. Kontakt bruger appens eksisterende mailadresse.

De seks billeder i `assets/perks/` er originale AI-genererede illustrationer af mad og drikke. De viser ingen faktisk forretning eller dens produkter. Ved fremtidige fotos skal brugsret og krav til kreditering dokumenteres inden tilføjelse. Hent ikke billeder fra kort, sociale medier eller bestillingssider.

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
