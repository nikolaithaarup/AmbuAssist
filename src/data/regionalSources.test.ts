import { BUNDLED_HOSPITAL_PHONE_NUMBERS } from "./hospitalPhoneData";
import { MEDICATION_COPIES } from "./medicationSources";
import { CONTACT_CONTEXT, DESTINATION_CONTEXT, DESTINATION_COPIES, describeCopies, withPublicContext } from "./regionalSources";
import { SUPPORT_NUMBERS_FALLBACK } from "./supportNumbersFallback";
import { TROMBOLYSIS_CONTEXT, TROMBOLYSIS_COPIES } from "./trombolysisSources";

test("bundled contact numbers match documented public sources, not generic switchboards", () => {
  const contacts = Object.fromEntries([...SUPPORT_NUMBERS_FALLBACK, ...BUNDLED_HOSPITAL_PHONE_NUMBERS]
    .map(({ id, phone }) => [id, phone]));
  expect(contacts).toMatchObject({
    cvi_byen: "+4538697711", cvi_midt: "+4538697722", cvi_nord: "+4538697733", cvi_syd: "+4538697744",
    sociale_doegnvagt_kbh: "+4533173333",
    rh_kardiologisk_bagvagt: "+4535451699", RH_kardiologi_bagvagt: "+4535451699",
    rh_traumesekretaer: "+4535453193", RH_main: "+4535453193",
    RH_evt: "+4535450688", RH_trombolyse_born: "+4535450688", rh_trombolyse_boern: "+4535450688",
    RH_trombolyse: "+4535456381", BBH_trombolyse: "+4529203449",
    GLO_neuro_apopleksi: "+4538630357",
  });
});

test.each(["da", "en"] as const)("public context and dated copies work offline in %s", (lang) => {
  for (const source of [...DESTINATION_CONTEXT, ...DESTINATION_COPIES, ...CONTACT_CONTEXT,
    ...MEDICATION_COPIES, ...TROMBOLYSIS_CONTEXT, ...TROMBOLYSIS_COPIES]) {
    expect(source.title[lang]).toBeTruthy();
    expect(source.subtitle[lang]).toBeTruthy();
    expect(source.url[lang]).toMatch(/^https:\/\//);
  }
  const meds = describeCopies(lang, MEDICATION_COPIES);
  expect(meds.filter((m) => /passeret|has passed/.test(m.subtitle)).map((m) => m.id)).toEqual(["4", "5"]);
  const copies = describeCopies(lang, DESTINATION_COPIES);
  expect(copies.every((s) => s.subtitle.includes("2025"))).toBe(true);
  const once = withPublicContext(lang, DESTINATION_CONTEXT, copies);
  expect(withPublicContext(lang, DESTINATION_CONTEXT, once)).toEqual(once);
});

test("older reference payloads retain notes without dating unrelated links or losing context", () => {
  const first = DESTINATION_COPIES[0];
  const note = { en: "Local note", da: "Lokal note" };
  const replaced = { ...first, subtitle: note, url: { da: "https://example.org", en: "https://example.org" } };
  expect(describeCopies("da", DESTINATION_COPIES, [replaced])[0].subtitle).toBe(note.da);
  const annotated = describeCopies("da", DESTINATION_COPIES, [{ ...first, subtitle: note }]);
  expect(annotated[0].subtitle).toContain("2025");
  expect(annotated[0].subtitle).toContain(note.da);
  expect(withPublicContext("da", DESTINATION_CONTEXT, annotated)).toHaveLength(3);
});
