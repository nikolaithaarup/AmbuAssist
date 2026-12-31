# Independent score recheck · 31 December 2026

**Engineering review only. Clinical acceptance remains open.** Baseline [#115 at 3efb2d2](https://github.com/nikolaithaarup/AmbuAssist/commit/3efb2d23ca1e1e6868946c6e52d7fcd6de71d2bd). Dates identify editions or the engineering review. Current ambulance authority and effective dates still require a regional clinical owner. Use synthetic observations only.

## NEWS2

I compared the app's point bands with the coloured cells in [RCP chart 3, December 2022](https://www.rcp.ac.uk/media/eczf5mvm/news2-chart-3_news-observation-chart_2022_0_0.pdf), then transcribed independent runs of equal points in [acceptance.test.ts](../src/domain/news2/acceptance.test.ts). The 1,601 single-axis checks cover 100 respiratory rates, 350 systolic pressures, 350 pulse rates, 401 temperatures in tenths and 100 saturations in each of four scale/oxygen settings. These are input limits, without physiological endorsement. They cover one variable at a time.

Use RR 16, systolic BP 120 mmHg, pulse 72, temperature 37 °C and alertness A. On Scale 2 compare the **saturation contribution** with the **total including oxygen**.

| SpO₂ | Air points / total | Supplemental O₂ points for saturation / total |
| --- | --- | --- |
| 83% | 3 / 3 | 3 / 5 |
| 88–92% | 0 / 0 | 0 / 2 |
| 93–94% | 0 / 0 | 1 / 3 |
| 95–96% | 0 / 0 | 2 / 4 |
| 97–100% | 0 / 0 | 3 / 5 |

At 97% on oxygen the single-parameter warning must coexist with the aggregate alert. Remove either oxygen status or consciousness and expect no total. RR 8, SpO₂ 83% on O₂, SBP 90, pulse 131, U and 35 °C give 20. Six 3s and oxygen's 2 are possible because low temperature can score 3.

The original screen passes a dense array. The exposed sum helper returned 0 for a sparse array of otherwise zero-point cells. It now rejects holes and impossible oxygen or ACVPU points. Invalid numeric coercion and contradictory alert inputs also fail closed. No chart band changed in this pass.

**Clinician check.** Review [RCP recommendations 1–4 and 10–12](https://www.rcp.ac.uk/media/ctulqqbn/news2-executive-summary_0.pdf) and [implementation guidance pp. 4–6](https://www.rcp.ac.uk/media/umzn4ntq/news2_additional-guidance-002-_0.pdf). Confirm age ≥16, pregnancy exclusion, caution with spinal cord injury, new confusion and documentation of a competent clinician's Scale 2 decision with blood-gas evidence of hypercapnic respiratory failure and prescribed 88–92% target. The screen presents guidance and cannot verify eligibility. Confirm the local response and wording, especially 1–4 without a red parameter (RCP low, app low–moderate) and ≥7 (RCP emergency assessment). Do not infer ambulance escalation intervals from hospital thresholds.

## Other assessments

| Instrument | Evidence and challenge | Decision still required |
| --- | --- | --- |
| NIHSS | [NINDS form, items 1c, 5–11](https://swostroke.ca/REST/module-files/284/original/NIHSS%20%28Updated%20Feb%202024%29.pdf). The 15 item maxima sum to 42. The previous all-maxima test simultaneously marked all four limbs immobile and two ataxic. The revised test preserves the sum separately. The app withholds conflicting findings when item 7 exceeds the count of limbs with possible movement or when item 9 is 3 despite following a one-step command. The reviewer sees the conflicting IDs. No answer is inferred. Item 11 now explicitly includes profound unilateral inattention. | Recheck the full exam sequence, official stimuli, partial effort, coma and UN exceptions. These checks cover specific contradictions only. A score of zero cannot exclude stroke. |
| PreSS | [ILCOR table 1 p. 8](https://ilcor.org/uploads/Appendix-B5-FA-EvUps-2024.pdf#page=8) and [Gude et al., 2026 p. 2](https://pmc.ncbi.nlm.nih.gov/articles/PMC12977746/pdf/#page=2). One negative stop and 60 positive paths. Arm drift plus head deviation gives 2 in part 2. DA/EN prompts now include head deviation, the full other-signs group and inability to report month or age. | Check [PPJ instructions p. 9](https://vip.regionh.dk/VIP/Redaktoer/1596.nsf/vLookupUpload/ATTACH-RHAP-C4WFCV/%24FILE/Skema%2C%20konkret%20udfyldelse%20af%20PPJ.pdf#page=9), current wording and specialist consultation. A known positive finding with another item unavailable still requires attention. This app withholds incomplete scores. No destination is derived. |
| Wells DVT | [NICE NG158 table 1](https://www.nice.org.uk/guidance/ng158/resources/venous-thromboembolic-diseases-diagnosis-management-and-thrombophilia-testing-pdf-66141847001797#page=7). All 1,024 binary selections, including alternative diagnosis −2, total −2 to 9, two-level boundary 1/2. | Keep the three-level model withheld. [Regional emergency appendix and AHH referral form](OTHER_SCORES.md) differ from NICE at exactly 3 cm and 3 days. The two regional sources differ on an equally likely alternative and the handling of score 3. Obtain the applicable prehospital edition. |
| Spinal trauma | [Danish NKR §8 p. 25](https://www.sst.dk/media/anldheui/p2-puljenkr-for-spinal-stabilisering-af-voksne-traumepatienter.pdf?hash=F6E0FFAD5C25C5B9535C1B6B24DB0ACA&sc_lang=da#page=25). Flowchart specifies ≥18 years and relevant trauma within 48 hours. Only isolated penetrating trauma takes the early negative branch. Uncertain assessments withhold advice. | Resolve the exact age boundary locally. The research population text on p. 23 uses >18. Confirm current ABC/GCS, neurological and extrication instructions. |
| Apgar and FLACC | All 243 five-item sums. [Apgar 1953 p. 261](https://digirepo.nlm.nih.gov/ext/document/101584647X152/PDF/101584647X152.pdf#page=2) includes 100 and above 140 in two-point pulse observations. The [Bristol FLACC chart p. 2](https://www.uhbristol.nhs.uk/media/3559615/flacc.pdf#page=2) includes disinterest at 1. | [AAP/ACOG 2015](https://doi.org/10.1542/peds.2015-2651) places interpretation bands in the five-minute term/late-preterm context. Confirm neonatal timing and response independently of total. The Bristol chart establishes points only. Review FLACC severity labels and local population. |
| BVC and ABC-STAMP | All 64 binary [Danish BVC](https://www.risk-assessment.no/files/bvc-versions/BVC%20Danish.pdf) paths. Bands 0, 1–2 and ≥3. [Region Sjælland ABC-STAMP](https://www.mvhospital.dk/job-og-uddannelse/alt-om-praktik/praktik-i-psykiatri/laeringsredskaber-til-elever-og-studerende-i-psykiatrisk-speciale/abc-stamp-recovery-og-chime-samt-isbar) gives eight observation areas without a score. | Check baseline behaviour and prehospital suitability. Neither tool certifies scene safety. |
| HINTS+ and CFS | [GRACE-3](https://pubmed.ncbi.nlm.nih.gov/37166022/) concerns trained examiners in adults with acute vestibular syndrome and nystagmus. Check hearing and indeterminate results. [Dalhousie CFS v2](https://www.dal.ca/sites/gmr/our-tools/clinical-frailty-scale.html) uses nine descriptors with [pre-illness baseline and disability limitations](https://cdn.dal.ca/content/dam/dalhousie/pdf/sites/gmr/CFS-Guidance-for-Use_2020Apr06_EN.pdf). | Confirm training, patient selection, disability exclusions and local applicability. The training declaration is self-reported. A peripheral pattern cannot exclude stroke. |

[Additional vectors](../src/domain/assessments/acceptance.test.ts) · [NIHSS cases](../src/domain/assessments/nihss.test.ts) · [Rendered conflicts](../src/features/assessment-tools/scoreReview.test.js)

Run `npm test -- --runInBand src/domain/news2 src/domain/assessments src/features/assessment-tools src/domain/wells-dvt src/domain/assessment-flow`. Record the reviewed commit, locale, reviewer, local source edition, effective date, expected and observed result, discrepancies and decision for each tool before release.
