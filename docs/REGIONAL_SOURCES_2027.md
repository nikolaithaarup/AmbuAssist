# Visitation og telefonnumre ved årsskiftet 2026/27

Kontrolleret 29. december 2026 mod kilderne nedenfor og det medfølgende datasæt fra `47f7189`. Kontrollen omfatter hverken data i produktion eller prøveopkald. Der er ikke ændret hospitalskoder, kliniske kriterier, telefonnumre eller regionale nøgler.

## Geografi og kilder

[Region Østdanmark, 21. december 2026](https://www.regionoest.dk/nyheder/2026/akutnumrene-1818-og-1813-fortsaetter-efter-aarsskiftet) bekræfter sammenlægningen fra 1. januar. Borgerne bruger fortsat 1813 i det hidtidige Region Hovedstaden og 1818 i det hidtidige Region Sjælland. Meddelelsen handler om borgernes adgang til hjælp. Den validerer hverken interne vagttelefoner eller ambulancevisitation i et nyt område.

AmbuAssist dækker kun de kortlagte adresser og kategorier i Region Hovedstadens hidtidige område. De fire planområder Nord, Midt, Byen og Syd fremgår af [sundhed.dk](https://www.sundhed.dk/sundhedsfaglig/information-til-praksis/hovedstaden/almen-praksis/patientbehandling/patientforloeb/visitation-hovedside/optageomraader-og-behandlingssteder-for-hovedfunktioner/behandlingssteder-akut/). Bornholm findes i regionsmatricen under Byen. Den særskilte københavnske gadefortegnelse har sin egen inddeling. Psykiatri er ikke med i den offentlige oversigt.

[Region Østdanmark har 46 kommuner](https://www.regionoest.dk/om-region-oestdanmark/sundhedstilstand). De [17 fra Region Sjælland](https://www.regionsjaelland.dk/servicemenu/om-os/om-region-sjaelland/fakta-om-region-sjaelland) er uden for datagrundlaget. De 29 hidtidige kommuner er repræsenteret ved [DAR-koder](https://danmarksadresser.dk/adressedata/kodelister/kommunekodeliste) i tre grupper.

- 24 kommuner går direkte til det eksisterende regionsopslag.
- Egedal, Furesø og Rudersdal kræver også entydig lokalitet i det opdelte opslag.
- København og Frederiksberg har gadeopslag med 1.794 gennemgåede regler og 19 stavevarianter i [afstemningen](visitation-review/reconciliation-manifest.json).

De 41 geografiske kolonner i skemaet omfatter både kommuner og delområder. [Postnumre](https://danmarksadresser.dk/om-adresser/postnumre) kan krydse kommunegrænser. Et gadenavn uden by søges kun i den københavnske fortegnelse. Modstridende stedoplysninger, ukendte kommunekoder og blandede GPS-forslag må ikke give et automatisk hospital. Mangelfulde udgivelser eller nye geografiske nøgler må ikke overskrive en komplet lokal kopi. Ved tvivl skal brugeren afklare placeringen og følge den lokale instruks.

De to links til kopier i Drive har samme kontrolsummer som filerne i `docs/visitation-source`. Gadefortegnelsen i `VisitationByen.pdf` viser revisionsdato 15.01.2025 på side 1. `VisitationRegionen.pdf` viser version 21.05.2025. Oprettelse af kopier i april 2026 er ingen faglig opdatering. En nyere, godkendt gadefortegnelse er ikke bekræftet.

## 43 afvigende hospitalskoder kræver faglig afklaring

[Det offentlige skema fra 21.10.2026](https://www.sundhed.dk/content/cms/59/97259_97259_97259_akut---oversigtsskema-over-behandlingssteder-21102026.pdf) er sammenholdt med alle 1.599 poster i [regionen-ledger.json](visitation-review/regionen-ledger.json). Der er 39 specialer pr. kolonne og 8 + 12 + 8 + 13 geografiske kolonner. De øvrige 1.556 koder stemmer overens. Sammenligningen vedrører koder, ikke adresser, forbehold, aldersgrænser eller enkeltstående kliniske beslutninger.

| Side og område | Række | Kolonner | Medfølgende | Oktober 2026 | Antal |
| --- | --- | --- | --- | --- | ---: |
| 1 Nord | Reumatologi | Alle | NOH | GLO | 8 |
| 2 Midt | Billeddiagnostik | Rudersdal (Birkerød) | HEH | NOH | 1 |
| 3 Byen | Reumatologi | Alle undtagen Bornholm | FRH | BBH | 7 |
| 3 Byen | Billeddiagnostik | Brønshøj/Husum | BBH | FRH | 1 |
| 4 Syd | Neurologi ekskl. apopleksi | Alle | GLO | HVH | 13 |
| 4 Syd | Apopleksi ekskl. trombolyse | Alle | GLO | HVH | 13 |

**Fysisk modtagested skal afklares før ændringer.** [Regionens meddelelse om neurologi i Syd, 06.05.2026](https://www.sundhed.dk/sundhedsfaglig/information-til-praksis/hovedstaden/almen-praksis/regionalt/nyheder/regionen-informerer/neurologisk-beh-syd-maj2026/) beskriver overdraget ansvar og en overgangsperiode med behandling i Glostrup. [Neurologi](https://www.sundhed.dk/sundhedsfaglig/information-til-praksis/hovedstaden/almen-praksis/patientbehandling/patientforloeb/visitation-hovedside/visitationsmeddelelser-ny/neurologi-og-neurofysiologi/neurologi/) angiver også Glostrup og den medfølgende neurologiske bagvagt. Der kan ikke udledes 43 nye kørselsdestinationer af skemaet. Den fagligt ansvarlige skal afstemme de seks rækker med den gældende præhospitale instruks og det aktive datasæt før frigivelse.

### Visning under afklaring

De 43 geografiske opslag ovenfor er spærret for de angivne specialer. Det samme gælder de 19 tilsvarende opslag i den separate bydelstabel, som hidtil viste kildeadvarslen. Her gælder det 11 bydele for reumatologi og 4 bydele for hver af de to neurologiske kategorier. Det er parallelle opslag, ikke yderligere afvigelser i regionsskemaet.

Opslaget viser **Modtagested ikke bekræftet**. I den tilstand udleverer appen ingen hospitalskode til visningen, henter ingen opkaldskontakt og tilbyder hverken opkald eller manuelt valg af hospital. Den valgte placering og visitationstype er fortsat synlige. Skift til et afklaret opslag viser igen det almindelige resultat.

Spærringen følger geografi og speciale i [opslagsfunktionen](../src/domain/destination/resolution.ts), også ved skift af hospitalskode i cache eller publicerede data. En bekræftet GPS-adresse, et manuelt valg eller en ny versionsdato kan ikke frigive opslaget. Før en spærring fjernes, skal den fagligt ansvarlige bekræfte den fysiske modtagematrikel i en gældende, godkendt lokal præhospital instruks. Dokumentér instruks, version, gyldighed, berørt område og speciale. Afstem de relevante tabeller og kontaktoplysninger, og kontrollér også ældre offlinekopier før frigivelse.

For at gentage gennemgangen med en lokal kopi af oktoberskemaet sammenholdes sidernes kolonneoverskrifter og specialer med `area`, `geography` og `category`. Læs `officialDestinations` i rækkefølge med skråstreg mellem koderne. `NOH_F` vises som NOH-F. Tabellen ovenfor angiver alle afvigelser. `npx jest src/features/destination/sourceReview.test.ts src/features/destination/DestinationTool.test.js --runInBand` kontrollerer alle 1.599 regionale opslag, 165 byopslag, ændrede koder og visningen ved skift af adresse og speciale. Testene henter ingen nye oplysninger.

## Telefonkontrol

Gennemgangen omfatter de 50 medfølgende hospitalsposter, 21 supportposter og brandsårsvagten. Der er offentlig dokumentation for følgende udvalgte roller.

| Rolle | Hvad der kan bekræftes |
| --- | --- |
| [CVI](https://www.sundhed.dk/sundhedsfaglig/information-til-praksis/hovedstaden/almen-praksis/patientbehandling/patientforloeb/visitation-hovedside/central-visitation/cvi-lok-tlf-fax/) og [Den Sociale Døgnvagt](https://densocialedognvagt.kk.dk/kontakt-os) | Alle fire CVI-numre og kommunens døgnnummer stemmer. |
| [RH kardiologi](https://www.sundhed.dk/sundhedsfaglig/information-til-praksis/hovedstaden/almen-praksis/patientbehandling/patientforloeb/visitation-hovedside/visitationsmeddelelser-ny/kardiologi/) og [Traumecentret](https://www.sundhed.dk/sundhedsfaglig/information-til-praksis/hovedstaden/almen-praksis/patientbehandling/patientforloeb/visitation-hovedside/visitationsmeddelelser-ny/akutklinikker-og-akutmodtagelser/) | Numrene stemmer for vagthavende kardiolog og Traumecentrets direkte linje. Den sidste kilde angiver SINE for ambulance og helikopter. Den dokumenterer ikke en bestemt sekretærfunktion eller et generelt hospitalsnummer. |
| [Stroke og trombolyse, maj 2026](https://www.sundhed.dk/sundhedsfaglig/information-til-praksis/hovedstaden/almen-praksis/patientbehandling/patientforloeb/visitation-hovedside/visitationsmeddelelser-ny/neurologi-og-neurofysiologi/apopleksi-og-trombolyse-tci-ny/) og [NNBV, 16.09.2026](https://nnbv.dk/iskaemisk-stroke-hos-boern-alder-29-dage-17-aar/) | BBH og RH stemmer for trombolyse med vagtskifte kl. 08 dansk tid efter startdatoens paritet. RH's EVT-nummer går igen ved mistanke om iskæmisk stroke hos børn i NNBV's aldersgruppe 29 dage til 17 år. |
| [RH brandsår](https://brandsaar.dk/overflytning-af-brandsa%CC%8Arspatienter/) | Telefonnummeret stemmer med vagthavende og det tilknyttede lommekort. |
| [Psykiatriske akutmodtagelser](https://www.sundhed.dk/sundhedsfaglig/information-til-praksis/hovedstaden/almen-praksis/patientbehandling/patientforloeb/forloebsbeskrivelser-icpc/p-psykisk/voksne/selvmordsforebyggelse-voksne/) | København og Hillerød stemmer. Amager og Glostrup har andre offentlige indgange end de medfølgende linjer. De operative roller kræver afklaring. |

**Konflikt ved Bispebjerg.** `BBH_neuro` og `BBH_psykiatri` har samme nummer. Den offentlige psykiatrioversigt bekræfter den psykiatriske funktion. [N10A](https://www.bispebjerghospital.dk/afdelinger-og-klinikker/neurologisk-afdeling/Patient/afsnit/Sider/Akut-Neurologisk-Modtagelse-N10A.aspx) oplyser en anden offentlig linje. Opkaldsknappen for den konkrete konflikt er derfor erstattet af en advarsel. Få N10A bekræftet lokalt. En offentlig afdelingslinje kan ikke uden videre bruges til præhospital melding.

De øvrige operative linjer kræver den autoriserede kontaktliste. [Giftlinjen](https://www.bispebjerghospital.dk/giftlinjen/om-giftlinjen/Sider/default.aspx) skelner fx mellem almindelig rådgivning og den faglige linje. Ingen interne numre er erstattet af offentlige omstillinger. De gamle scripts `src/dev/seed.ts` og `scripts/seedHospitalNumbers.js` kan overskrive data med testnumre og må ikke bruges på rigtige data. Læseren filtrerer disse testnumre fra. Ingen synkronisering er kørt.

## Andre kildedatoer

Kopien af strokeinstruksen fra Akutberedskabet er version 18 fra 02.10.2025, udskrevet 17.04.2026 med planlagt revision 02.10.2027. Den bekræfter vagtfordelingen og kontakt til EVT ved børn. De fem medicinlinks viser følgende datoer i de tilknyttede kopier.

| Instruks | Version | Fra | Planlagt revision |
| --- | ---: | --- | --- |
| Adrenalin | 18 | 24.09.2025 | 24.09.2027 |
| Amiodaron | 14 | 02.10.2025 | 02.10.2027 |
| Fentanyl | 16 | 06.01.2026 | 05.01.2029 |
| Heparin | 9 | 12.05.2022 | **10.05.2024** |
| S-ketamin | 2 | 01.10.2024 | **01.10.2026** |

Indhent de gældende instrukser for især heparin og S-ketamin. En passeret revisionsdato er ikke i sig selv en afgørelse om gyldighed. Doser og beregninger er uændrede.

Stikprøver på de øvrige links omfattede afsender og dokumenttitel for CFS, BVC, ABC-STAMP, STPS, Ankestyrelsen, borger.dk og de fire lovbekendtgørelser i `FieldReferenceContent.ts`. Det er ikke en gennemgang af klinisk eller juridisk indhold. De to tidligere SINE-links gav HTTP 404. [CFB](https://sikkerhedsnet.dk/undervisning/undervisningsmateriale/) har flyttet [håndbogen, s. 45–46](https://sikkerhedsnet.dk/media/j42neboc/hndbog-i-sine-20-web.pdf#page=45) og [øvelse 11, s. 8](https://sikkerhedsnet.dk/media/lcgbnvik/oevelseskatalog-sundhedsberedskab-a.pdf#page=8). Begge links er rettet. [NICE NG250](https://www.nice.org.uk/guidance/NG250/chapter/recommendations) er tilgængelig med [boks 1 og 2 på s. 10 og 12](https://www.nice.org.uk/guidance/ng250/resources/pneumonia-diagnosis-and-management-pdf-66144010347205#page=10).
