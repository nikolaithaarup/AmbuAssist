# Visitation med uafklaret modtagested

Den 29. december 2026 blev alle 1.599 poster i [regionsoversigten i 47f7189](visitation-review/regionen-ledger.json) sammenholdt med [sundhed.dk’s skema af 21. oktober 2026](https://www.sundhed.dk/content/cms/59/97259_97259_97259_akut---oversigtsskema-over-behandlingssteder-21102026.pdf). Sammenligningen følger 39 specialer og 41 geografiske kolonner på de fire sider. De 43 afvigelser gælder hospitalskoder. De dokumenterer ingen nye kørselsdestinationer.

| Side og planområde | Speciale | Område | Medfølgende kode | Offentlig kode | Antal |
| --- | --- | --- | --- | --- | ---: |
| 1 Nord | Reumatologi | Alle | NOH | GLO | 8 |
| 2 Midt | Billeddiagnostik | Rudersdal (Birkerød) | HEH | NOH | 1 |
| 3 Byen | Reumatologi | Alle undtagen Bornholm | FRH | BBH | 7 |
| 3 Byen | Billeddiagnostik | Brønshøj/Husum | BBH | FRH | 1 |
| 4 Syd | Neurologi ekskl. apopleksi | Alle | GLO | HVH | 13 |
| 4 Syd | Apopleksi ekskl. trombolyse | Alle | GLO | HVH | 13 |

De 19 tilsvarende opslag i [bydelstabellen](../src/features/destination/data/byen.ts) omfatter 11 for reumatologi og 4 for hver neurologisk kategori. [Opslagsfunktionen](../src/domain/destination/resolution.ts) spærrer efter område og speciale, også hvis en cache eller server leverer en anden kode. Ved **Modtagested ikke bekræftet** vises hverken hospitalsforslag, manuelt hospitalsvalg eller opkald.

[Regionens meddelelse om neurologi i Syd](https://www.sundhed.dk/sundhedsfaglig/information-til-praksis/hovedstaden/almen-praksis/regionalt/nyheder/regionen-informerer/neurologisk-beh-syd-maj2026/) beskriver en overgangsperiode, hvor behandlingsansvar og fysisk behandlingssted kan være forskellige. Før en spærring fjernes, skal den fagligt ansvarlige bekræfte modtagematriklen for området og specialet i gældende godkendt lokal præhospital instruks. Dokumentér instruks, version og gyldighed, og kontrollér datagrundlag, kontakt og offlinekopier.

Ved Bispebjerg har `BBH_neuro` og `BBH_psykiatri` samme nummer i [kontaktlisten](../src/data/hospitalPhoneData.ts). [Sundhed.dk](https://www.sundhed.dk/sundhedsfaglig/information-til-praksis/hovedstaden/almen-praksis/patientbehandling/patientforloeb/forloebsbeskrivelser-icpc/p-psykisk/voksne/selvmordsforebyggelse-voksne/) angiver det til psykiatrisk akutmodtagelse. [N10A](https://www.bispebjerghospital.dk/afdelinger-og-klinikker/neurologisk-afdeling/Patient/afsnit/Sider/Akut-Neurologisk-Modtagelse-N10A.aspx) oplyser en anden offentlig linje. Kun den konkrete neurologiske kontaktkonflikt spærrer for opkald. Den præhospitale kontakt kræver lokal bekræftelse. Ingen numre er erstattet.
