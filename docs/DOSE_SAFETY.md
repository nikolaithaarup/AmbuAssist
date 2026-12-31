# Weight, energy and medication review

**Review only.** No regional approval or independent clinical sign-off has been established. The numbers below identify the inherited configuration at `c1043b7` for reconciliation. They are unsuitable as standalone orders. No replacement doses have been introduced.

## Source register and holds

The five linked Region Hovedstaden, Akutberedskabet copies were printed on 3 April 2026. Comparison used the version box and visually inspected dose tables on page 2, plus page 3 for fentanyl. A planned review date does not establish current validity. Recheck each against live VIP, delegated role, indication, patient group, administered doses, local stock, preparation and route before considering release.

| Stored row and parameters | Local copy, effective date, scheduled review | Disposition in this candidate |
| --- | --- | --- |
| Fentanyl, 1 microgram/kg, no fixed maximum, 50 micrograms/mL | [v16](https://drive.google.com/file/d/1nOvdom_I7opEDVIJNyBIlOFekYNTBrve/view), 2026-01-06, 2029-01-05 | Held. Stock strength agrees. Individual adjustment, pediatric consultation, route and cumulative limits cannot be inferred. |
| Ketamine, 0.25 mg/kg, 25 mg maximum, 25 mg/mL | [S-ketamin v2](https://drive.google.com/file/d/1qs-4YA5GqsrKTkKI2alWHGTk_4O4dH5W/view), 2024-10-01, 2026-10-01 | Held. Generic name and S-ketamine cannot be treated as interchangeable. Printed table lists age under 16 as a contraindication, requires consultation under 18, and does not substantiate the fixed cap. Review due date passed. |
| Adrenaline (IV), 0.01 mg/kg, 1 mg maximum, no configured strength | [v18](https://drive.google.com/file/d/16c6SlduR87W5q6HYHIeDN5YHq_66QeI1/view), 2025-09-24, 2027-09-24 | Prepubertal cardiac arrest arithmetic only. Local copy supports ratio, requires competence and AMK physician order. ERC 2025 supports the single-dose cap. Confirm scope and order for each calculation. No assumed dilution or volume. Divergent name, ratio, cap or added strength held. The instruction restricts this arrest indication to paramedics and nurse anaesthetists. A checkbox cannot verify their authority. |
| Amiodarone, 5 mg/kg, 450 mg maximum, 50 mg/mL | [v14](https://drive.google.com/file/d/1XRcxE4FfTeQi-GhOVi-AnuMfSOMeBpve/view), 2025-10-02, 2027-10-02 | Held. Stock strength matches. The inherited maximum is unsupported for a single dose. Local treatment sequence and ERC shock-specific limits require reconciliation. |
| Heparin, 100 IE/kg, 10,000 IE maximum, 1,000 IE/mL | [v9](https://drive.google.com/file/d/11oxmBDzYN_dMW1QNT2FM8Hp63pnTSH2W/view), 2022-05-12, 2024-05-10 | Held. Stock strength matches. Printed STEMI/PCI instruction specifies a fixed amount with a cardiologist's order. It does not support this weight rule. Review due date passed. |

[ERC Paediatric Life Support 2025](https://www.sciencedirect.com/science/article/pii/S0300957225002795), [ERC executive summary](https://erc.edu/media/ad5dtph1/gl2025-01-exec-e.pdf) and [Danish Resuscitation Council 2025](https://genoplivning.dk/wp-content/uploads/2026/01/ALS_folder_born_2025.pdf) inform the checks for initial defibrillation and pediatric arrest. The existing 4 J/kg initial calculation has a fixed 120 J app ceiling. Device-specific ceilings and subsequent shocks require the applicable local algorithm. Capped energy requires confirmation. No shock escalation is inferred.

The earlier 1–12 year window included unsupported extrapolation. This revision confines the fallback 2 × years + 8 kg to numeric inputs from 1 through 10 inclusive, as printed on the [Danish Resuscitation Council 2025 card](https://genoplivning.dk/wp-content/uploads/2026/01/ALS_folder_born_2025.pdf). The 11 and 12 year ruler ticks remain available for entering age with measured weight. Changing age preserves both a measurement and any invalid weight entry. Clear the weight field explicitly to use an estimate. [RCUK's educational FAQ](https://www.resus.org.uk/professional-library/faqs/faqs-advanced-life-support) discusses this approximation for 1–10 years. It cannot authorize the local range. Estimated results require checking the weight basis. A typed measurement takes precedence, including an invalid one that blocks calculations. Independent review of the age range, estimation method and device assumptions remains open.

## Arithmetic and failure evidence

Run `npm test -- --runInBand src/domain/medication src/domain/paediatric src/features/weight-joule-dose src/state/settings` with synthetic data.

- [BIPM SI prefixes](https://www.bipm.org/en/measurement-units/si-prefixes/) define the independent conversion vectors in `medicationDraft.test.ts`. Synthetic 0.25 mg/kg, 5 mg cap and 25 mg/mL must preserve a 0.2 mL result at 25 kg in all three mass units. IE/IU is kept separate. An incompatible change clears values and retains requirements for prior limits.
- `WeightJouleDoseScreen.test.js` exercises the editor, held rows, malformed storage, input changes and per-calculation checks. The arithmetic tests also cover negative, zero, non-finite, overflow and missing values. Decimal precision limits in the editor are representation guards, not clinical thresholds. Display precision does not establish a deliverable syringe volume or available defibrillator setting.
- User-defined settings remain local arithmetic, subject to explicit verification before displaying results. Old values can be numerically plausible after historical relabelling. The application cannot authenticate a prescription, recognize every drug synonym or establish whether a previously missing custom cap was intentional. Reconcile all saved configurations before use.

## Independent acceptance required before release

- [ ] Clinical lead and pharmacy compare the five rows to current signed instructions, resolve all holds explicitly, verify dilution, indication, competence, age/puberty, repeat/cumulative limits and required consultation. Document version, effective date, reviewer and decision.
- [ ] Pediatric lead confirms weight basis and scope. Equipment lead checks initial energy, device-specific ceiling, rounding, shock sequence and local defibrillator models. Verify fractional values with independent arithmetic.
- [ ] Use synthetic values on actual target devices. Check keyboard, wheel, sub-unit decimal, incompatible unit switch, retained cap, missing strength, failed storage, and return from settings. Confirm no prior result survives invalid input.
- [ ] Owner decides whether shared-device custom configurations are permitted and how existing edits will be reconciled or quarantined. No patient information belongs in a medicine name or stored preference.
