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

Den normale visning ligger under `/tools/crew-perks` med AmbuAssists eksisterende adgangskontrol. Kun webpreviewet fra `preview/crew-perks` tilbyder `/crew-demo` uden Portal-login. På `review/aa-2027-readiness` kan eksemplerne afprøves i en afgrænset testsession efter Vercel-login. Begge eksempelvisninger kræver tom `published.json` ved eksport og slår serverfeedback fra. Andre grene viser som udgangspunkt kun udgivne tilbud. Eksempelvisningen indeholder kun fiktive data. QR-eksemplet kan åbnes nederst hos Kaffevagt 42 og giver ingen rabat. Kortsøgningen i demoen bruger kun områdets navn.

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

### Beskyttet gennemgang

Åbn det konkrete deployments HTTPS-adresse, og vælg **Start test**. Sessionskontrollen kræver det aftalte Vercel-projekt, GitHub-repository, previewgren og den genererede vært. Vercel Authentication skal være aktiv. Appen kontrollerer versionsfilen på samme vært ved start, ved genoptagelse og hvert minut i en synlig fane. En anden vært, omdirigering, forkert version eller tab af adgang afviser testen.

Sessionen giver adgang til forsiden, indstillinger, Mandskabsfordele og Visitation med det medfølgende datasæt. Brug kun testadresser. Visitation foretager ingen GPS-opslag eller opkald i testen. Der oprettes ingen Portal-session, rettigheder eller offlineadgang. Testen og de fiktive stemmer nulstilles ved genindlæsning, logout, mistet forbindelse eller efter 30 minutter. Dette er ingen afprøvning af Portalens adgangskontrol.

Kør følgende lokalt med et rent miljø efter installation af Playwright. Værtsnavnet er et testeksempel. Browseren henter kun den lokale eksport.

```sh
export VERCEL_URL=ambuassist-123abc456-nikolaithaarups-projects.vercel.app
VERCEL_ENV=preview VERCEL_GIT_COMMIT_REF=review/aa-2027-readiness \
  VERCEL_GIT_COMMIT_SHA="$(git rev-parse HEAD)" VERCEL_GIT_REPO_ID=1191636874 \
  VERCEL_PROJECT_ID=prj_im7kCXg1SUIk7qhpMX201RK8aSjE npm run web:export
node scripts/testBrowserAudit.mjs --review
unset VERCEL_URL
```

## Lille feedbackskala ved tilbud (review)

Detaljesiden har et kompakt eksempel på "Fik du rabatten?" med tommel op og ned.
Det handler om, hvorvidt rabatten fungerede, **ikke** om hvor god butikken er.
Et nyt tryk ændrer svaret; samme ikon igen fjerner svaret. Eksemplet viser kun
antallet af positive erfaringer, aldrig et negativt antal. Det viser ét fiktivt
svar pr. filial i den aktuelle webside. Det er tydeligt mærket DEMO; der sendes
ingen besked, data gemmes kun i hukommelsen, og genindlæsning nulstiller dem.
Valget er isoleret pr. fiktiv filial og ændres ikke med sproget. Der kan ikke
stemmes på rigtige tilbud via denne demo.

### Før aktivering for rigtige tilbud

Den normale klient har kun Portalens adgangsstatus og kan også være offline
eller have en lokal BAM-profil. Den har ikke et serververificerbart
AmbuAssist-token. Portalens cookie er host-only, og Firestore-reglerne afviser
alle direkte læse- og skriveforsøg. Den særskilte Watch-simulationsdatabase må
ikke genbruges. Ingen Firestore-regler, produktion, Portal-roller, betalte
tjenester eller rigtige tilbud er ændret.

Implementér den virkelige funktion bag en separat, default-false
aktiveringsgate. Den anbefalede retning er et snævert Portal-endpoint, som
genbruger Portalens **servervaliderede** session og aktive AmbuAssist-adgang.
Native/legacy og offline må ikke skrive stemmer. Brug Portalens eksisterende
præcise origin-allowlist, CSRF-/sessionkontrol, HTTPS og no-store. UI-status,
et bruger-id eller BAM-id modtaget fra klienten er aldrig bevis. En særskilt
server-only databaseadgang til feedback må ikke åbne klientens Firestore-regler
eller låne Watch-simulationsnøgler.

- Serveren ejer en allowlist over aktive, publiceringsgodkendte filialer og en
  uforanderlig tilbudsrevision for hver aftale. Kontroller filial/revision og
  gyldighed ved både læsning og skrivning. Ændrede rabatvilkår får en ny
  revision; oversættelse og åbningstider behøver ikke nulstille erfaringer.
- Acceptér kun branchId, offerRevision og ønsket vote (worked /
  not-worked / null). Afvis øvrige felter. Én stemme pr. autentificeret
  Portal-bruger og revision; brugeridentiteten afledes udelukkende på
  serveren. Brug et server-afledt pseudonym pr. revision til opslag, ikke
  e-mail, navn eller BAM-id. Gem kun stemme og nødvendig revisions-/slettedata,
  ingen fritekst, patientdata, position, medarbejder-ID eller profiler.
- Beregn den gamle stemme og nye positive/negative totaler i én transaktion.
  Genforsøg er idempotente (sæt ønsket valg; ingen inkrementering på klienten).
  Brug den rene transition i feedback.ts; en klient må ikke kunne angive
  totaler. Null sletter stemmen. Beskyt samtidige skrivninger og sessionens
  udløb; serveren validerer altid roller. Undgå offline-køer og automatiske
  genforsøg efter udlogning eller tilbudsudløb.
- Returnér kun myVote og positiveCount til den almindelige bruger;
  aldrig andre brugeres stemmer, identiteter eller negativ total. Den
  administrative funktion skal være en separat rollebeskyttet gennemgangsliste
  af filial/revision med negativ total og eventuelt status markeret til
  kontrol. Ingen automatisk kontakt til stedet, ændret publicering eller
  offentligt negativt tal.
- Aftal dataminimering, sletning/retention og brugerrettigheder, herunder
  sletning efter kontolukning eller tilbagetrækning. Begræns antal anmodninger
  og log ikke stemmer sammen med person-/adgangsdata. Vis en neutral status
  ved offline/fejl: intet svar er registreret, og totalen er utilgængelig
  snarere end et konstrueret nul.
- Afprøv først isoleret med to testkonti og fiktive revisioner: samme
  kontos gentagne klik og samtidige anmodninger, skift, sletning, forskellige
  konti og filialer, udløb, forkert revision, gæst/legacy/offline, udlogning,
  CSRF, afvist rolle, fejlet transaktion samt afgrænset administrativ visning.
  Verificer, at live-listen ikke kan få demoens stemmer. Før godkendelse af
  den servervaliderede funktion forbliver feedbacken et lokalt demo-eksempel.

### Klargjort serverintegration (særskilt review)

I review/crew-perks-live-feedback-20261229 er den rigtige klient adskilt fra
den fiktive demo. Den er slået fra, medmindre EXPO_PUBLIC_CREW_PERKS_FEEDBACK=1
og appen viser en aktiv, godkendt filial med en feedbackRevision. Kun online
webbrugere med en aktiv, serververificeret Portal-session kan se/afgive et
svar. Gæster, offline-cache og legacy BAM-profiler kan ikke stemme. Den
tilhørende Portal-reviewgren er review/ambuassist-offer-feedback-20261229.
Begge grene er klargjort, men ingen livekonfiguration eller data er oprettet.

Den lille skala henter serverens positive total og eget svar, ændrer/sletter
med eksplicit ønsket tilstand, og viser ikke et optimistisk resultat. Ved
mistet svar vises neutral fejl; nyt forsøg henter kun tilstanden, ikke en ny
stemme. Et skift af konto, filial eller revision afbryder uafsluttede
anmodninger i klienten. Ingen lokal kø eller lagring af stemmer eller
brugeridentitet.

Importer godkendte tilbud med det eksisterende perks:update-script, som nu
udleder en stabil SHA-256 feedbackRevision af filial og væsentlige tilbudsvilkår.
En ændring i rabat, scope, instruktioner, betingelser, adresse eller
gyldighedsdatoer giver en ny revision. Åbningstider og seneste bekræftelse
ændrer ikke revisionen. Ældre poster uden revision er fortsat uden feedback.
Kør npm run --silent perks:feedback-manifest for at fremstille Portalens
server-ejede manifest fra det **godkendte publicerede katalog**, ikke fra
private arbejdsfiler. Uoverensstemmende revisionshash afvises ved aktiveret
feedback-build. Ved rettelse/tilbagetrækning skal Portalens gamle revision
deaktiveres før den nye visning frigives.

Før første aktivering, gennemfør den særskilte Portal-checkliste med
syntetiske testkonti og godkendt isoleret database, retention/sletning,
anmodningsbegrænsning og præcis kanonisk oprindelse. Kontroller også
genoptagelse på fysisk iPhone med en gyldig Portal-session. Den normale
fiktive reviewgren fungerer fortsat uafhængigt uden alle disse indstillinger.
