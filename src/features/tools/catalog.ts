import type { Href } from "expo-router";
import type { Key } from "../../i18n/strings";

export type ToolDefinition = {
  path: Extract<Href, string>;
  titleKey: Key;
  descKey?: Key;
  searchTerms?: string;
};

export const HOME_TOOLS: ToolDefinition[] = [
  { path: "/tools/assessment-tools/cardiac-resus" as Extract<Href, string>, titleKey: "tool_cardiacResus_title", descKey: "tool_cardiacResus_desc" },
  { path: "/tools/destination", titleKey: "tool_dest_title", descKey: "tool_dest_desc" },
  { path: "/tools/weight-joule-dose", titleKey: "tool_weightDose_title", descKey: "tool_weightDose_desc" },
  { path: "/tools/trombolysis", titleKey: "tool_trombolysis_title", descKey: "tool_trombolysis_desc" },
  { path: "/tools/assessment-tools/bloodgas", titleKey: "tool_bloodgas_title", descKey: "tool_bloodgas_desc" },
  { path: "/tools/support-numbers", titleKey: "tool_supportNumbers_title", descKey: "tool_supportNumbers_desc" },
  { path: "/tools/exams", titleKey: "tool_exams_title", descKey: "tool_exams_desc" },
  { path: "/tools/assessment-tools", titleKey: "tool_assessment_title", descKey: "tool_assessment_desc" },
  {
    path: "/tools/crew-perks",
    titleKey: "tool_crewPerks_title",
    searchTerms: "mandskabsfordele mandskabsrabat tilbud mad drikke kaffe crew perks food drink coffee discounts",
  },
];

export const ABOUT_SUPPORT_TOOL: ToolDefinition = {
  path: "/tools/about-support",
  titleKey: "tool_about_support_title",
  descKey: "tool_about_support_desc",
};

export const FAVOURITABLE_TOOLS: ToolDefinition[] = [
  ...HOME_TOOLS,
  { path: "/tools/assessment-tools/nihss", titleKey: "nihss_title", searchTerms: "stroke apopleksi slagtilfælde national institutes health stroke scale neurologi" },
  { path: "/tools/assessment-tools/press", titleKey: "press_title", searchTerms: "stroke præhospital apopleksi prehospital stroke score" },
  { path: "/tools/assessment-tools/hints", titleKey: "tool_hints_title", searchTerms: "svimmelhed dizziness vertigo nystagmus hints+" },
  { path: "/tools/assessment-tools/apgar", titleKey: "tool_apgar_title", searchTerms: "nyfødt newborn barn neonate" },
  { path: "/tools/assessment-tools/flacc", titleKey: "tool_flacc_title", searchTerms: "pain børn smerter barn paediatric" },
  { path: "/tools/assessment-tools/bvc", titleKey: "tool_bvc_title", searchTerms: "brøset violence checklist vold aggression voldsrisiko" },
  { path: "/tools/assessment-tools/cfs", titleKey: "tool_cfs_title", searchTerms: "clinical frailty scale skrøbelighed geriatri" },
  { path: "/tools/assessment-tools/abcstamp", titleKey: "abcstamp_title", searchTerms: "abc stamp abc-stamp adfærd observation behaviour mental status psykiatri" },
  { path: "/tools/assessment-tools/radio", titleKey: "tool_radio_reference_title", searchTerms: "sine radiobrug radio use communication kommunikation" },
  { path: "/tools/assessment-tools/lovgivning", titleKey: "tool_legal_reference_title", searchTerms: "law legislation jura legal lovgivning" },
  { path: "/tools/brandsaar", titleKey: "tool_burns_title" },
  { path: "/tools/assessment-tools/news2", titleKey: "tool_news2_title" },
  { path: "/tools/assessment-tools/wells-dvt", titleKey: "tool_wells_title" },
  { path: "/tools/assessment-tools/spinal-trauma", titleKey: "tool_spine_title" },
  { path: "/tools/assessment-tools/neurological", titleKey: "tool_neuro_title" },
  { path: "/tools/assessment-tools/paediatric", titleKey: "tool_paediatric_title" },
  { path: "/tools/assessment-tools/behavioural-geriatric", titleKey: "tool_behaviouralGeriatric_title" },
  { path: "/tools/assessment-tools/bloodgas/acid-base", titleKey: "tool_bg_acidbase_title" },
  { path: "/tools/assessment-tools/bloodgas/patterns", titleKey: "tool_bg_patterns_title" },
  { path: "/tools/assessment-tools/bloodgas/infection", titleKey: "tool_bg_infection_title" },
];
