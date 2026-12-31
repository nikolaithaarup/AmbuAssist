# NEWS2 verification record

Source for the component vectors in [scoring.test.ts](../src/domain/news2/scoring.test.ts) is the [RCP chart 3, December 2022](https://www.rcp.ac.uk/media/eczf5mvm/news2-chart-3_news-observation-chart_2022_0_0.pdf), checked visually against the coloured cells. See also [RCP implementation guidance, page 5](https://www.rcp.ac.uk/media/umzn4ntq/news2_additional-guidance-002-_0.pdf) and [recommendations 25–29](https://www.rcp.ac.uk/media/ctulqqbn/news2-executive-summary_0.pdf). These are external references. Danish regional authorisation, effective date and independent clinical sign-off are unknown.

Independent reviewer, using synthetic data only

- [ ] Verify each band edge in both languages against the original. Check 93 and 97 on Scale 2 give respectively 0 and 0 saturation points on air, 1 and 3 with O₂. Oxygen contributes a further 2 independently.
- [ ] Confirm scope (16 and older, excluding pregnancy), documented clinician decision for Scale 2, confirmed hypercapnic respiratory failure and prescribed 88–92% target. Check new confusion versus unchanged chronic state.
- [ ] Review the technical entry limits in scoring.ts with local equipment leads. They define supported input only, not physiologic or therapeutic cutoffs. Whole numbers except temperature in tenths. Outside the envelope, no total.
- [ ] Try missing oxygen and consciousness, unavailable measurement, invalid pasted input, corrections and reset. Confirm no guidance based on a partial total and a visible single-parameter warning even at 5–6 and ≥7.
- [ ] Verify escalation wording against approved instructions. Record reviewer, source version, local scope, decision and date before release.
