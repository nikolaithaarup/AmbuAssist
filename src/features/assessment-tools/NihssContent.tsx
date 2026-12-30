import type { Key } from "../../i18n/strings";
import { useT } from "../../i18n/useT";
import type { ReferenceDoc } from "../../services/referenceService";
import { assessNihss, untestable, type NihssAnswer } from "../../domain/assessments/nihss";
import { Linking, Pressable, Text, View } from "react-native";
import { theme } from "../../ui/theme";
import {
  FixedChoiceAssessment,
  type FixedChoiceItem,
} from "../assessment-flow/FixedChoiceAssessment";

type Item = { id: string; titleKey: Key; options: readonly { labelKey: Key; points: number }[] };
const option = (labelKey: Key, points: number) => ({ labelKey, points });
const itemsDefinition: readonly Item[] = [
  { id: "1a", titleKey: "nihss_1a_title", options: [option("nihss_1a_opt_alert", 0), option("nihss_1a_opt_drowsy", 1), option("nihss_1a_opt_obtunded", 2), option("nihss_1a_opt_coma", 3)] },
  { id: "1b", titleKey: "nihss_1b_title", options: [option("nihss_1b_opt_both", 0), option("nihss_1b_opt_one", 1), option("nihss_1b_opt_neither", 2)] },
  { id: "1c", titleKey: "nihss_1c_title", options: [option("nihss_1c_opt_both", 0), option("nihss_1c_opt_one", 1), option("nihss_1c_opt_neither", 2)] },
  { id: "2", titleKey: "nihss_2_title", options: [option("nihss_2_opt_normal", 0), option("nihss_2_opt_partial", 1), option("nihss_2_opt_forced", 2)] },
  { id: "3", titleKey: "nihss_3_title", options: [option("nihss_3_opt_none", 0), option("nihss_3_opt_partial", 1), option("nihss_3_opt_complete", 2), option("nihss_3_opt_bilateral", 3)] },
  { id: "4", titleKey: "nihss_4_title", options: [option("nihss_4_opt_normal", 0), option("nihss_4_opt_minor", 1), option("nihss_4_opt_partial", 2), option("nihss_4_opt_complete", 3)] },
  { id: "5L", titleKey: "nihss_5L_title", options: [option("nihss_5_opt_noDrift", 0), option("nihss_5_opt_drift", 1), option("nihss_5_opt_someEffort", 2), option("nihss_5_opt_noEffort", 3), option("nihss_5_opt_noMovement", 4)] },
  { id: "5R", titleKey: "nihss_5R_title", options: [option("nihss_5_opt_noDrift", 0), option("nihss_5_opt_drift", 1), option("nihss_5_opt_someEffort", 2), option("nihss_5_opt_noEffort", 3), option("nihss_5_opt_noMovement", 4)] },
  { id: "6L", titleKey: "nihss_6L_title", options: [option("nihss_6_opt_noDrift", 0), option("nihss_6_opt_drift", 1), option("nihss_6_opt_someEffort", 2), option("nihss_6_opt_noEffort", 3), option("nihss_6_opt_noMovement", 4)] },
  { id: "6R", titleKey: "nihss_6R_title", options: [option("nihss_6_opt_noDrift", 0), option("nihss_6_opt_drift", 1), option("nihss_6_opt_someEffort", 2), option("nihss_6_opt_noEffort", 3), option("nihss_6_opt_noMovement", 4)] },
  { id: "7", titleKey: "nihss_7_title", options: [option("nihss_7_opt_absent", 0), option("nihss_7_opt_one", 1), option("nihss_7_opt_two", 2)] },
  { id: "8", titleKey: "nihss_8_title", options: [option("nihss_8_opt_normal", 0), option("nihss_8_opt_mild", 1), option("nihss_8_opt_severe", 2)] },
  { id: "9", titleKey: "nihss_9_title", options: [option("nihss_9_opt_none", 0), option("nihss_9_opt_mild", 1), option("nihss_9_opt_severe", 2), option("nihss_9_opt_mute", 3)] },
  { id: "10", titleKey: "nihss_10_title", options: [option("nihss_10_opt_normal", 0), option("nihss_10_opt_mild", 1), option("nihss_10_opt_severe", 2)] },
  { id: "11", titleKey: "nihss_11_title", options: [option("nihss_11_opt_none", 0), option("nihss_11_opt_mild", 1), option("nihss_11_opt_severe", 2)] },
];

export default function NihssContent({ lang, reference }: { lang: "en" | "da"; reference: ReferenceDoc | null }) {
  const { t } = useT();
  const da = lang === "da";
  const arms = da ? "Arm strakt, håndflade ned. 90° siddende eller 45° liggende i 10 sek. Start på ikke-paretisk side. Ved drift når armen ikke underlaget." : "Arm extended, palm down. 90° seated or 45° supine for 10 s. Start on unaffected side. Drift stops short of support.";
  const legs = da ? "30° i rygleje i 5 sek. Start på ikke-paretisk side. Ved drift når benet ikke lejet." : "30° supine for 5 s. Start on unaffected side. Drift stops short of the bed.";
  const prompts: Record<string,string> = {
    "1a": da ? "Vurdér respons trods barrierer. 1 ved let stimulus, 2 ved gentagen eller kraftig stimulus, 3 kun ved reflekser eller ingen respons." : "Assess despite barriers. 1 for mild stimulation, 2 for repeated or strong stimulation, 3 for reflexes only or no response.",
    "1b": da ? "Måned og alder. Kun første svar uden hjælp. Ved manglende tale af anden grund end afasi gives 1. Ved manglende forståelse pga. afasi eller stupor gives 2." : "Month and age. First unaided answer. Score 1 for a non-aphasic speech barrier, 2 if aphasia or stupor prevents comprehension.",
    "1c": da ? "Åbn og luk øjne, knyt og åbn ikke-paretisk hånd. Demonstrér ved behov. Godkend tydeligt forsøg trods svaghed. Brug alternativ ved fysisk hindring." : "Open and close eyes, grip and release with unaffected hand. Demonstrate if needed. Credit clear attempts despite weakness. Substitute for physical barriers.",
    "2": da ? "Kun horisontalt blik. Overvindelig deviation giver 1, tvungen deviation eller total ukorrigerbar blikparese giver 2." : "Horizontal gaze only. Overcome deviation scores 1, forced deviation or persistent total gaze palsy scores 2.",
    "3": da ? "Undersøg alle kvadranter og dobbeltsimultan stimulation. Ekstinktion giver 1 og indgår også i punkt 11." : "Confront all quadrants and use double simultaneous stimulation. Extinction scores 1 and informs item 11.",
    "4": da ? "Vis tænder, løft bryn og luk øjne. Skeln mellem let asymmetri, nedre facialisparese og komplet øvre og nedre parese." : "Show teeth, raise brows and close eyes. Distinguish asymmetry, lower face paralysis and complete upper and lower paralysis.",
    "5L":arms,"5R":arms,"6L":legs,"6R":legs,
    "7": da ? "Finger-næse og knæ-hæl bilateralt. Kun ataksi ud over kraftnedsættelsen tæller. Ved paralyse eller manglende forståelse scores 0." : "Test finger–nose and heel–shin bilaterally. Only count ataxia exceeding weakness. Score 0 with paralysis or inability to understand.",
    "8": da ? "Sammenlign ansigt, arme, krop og ben. Kun udfald tilskrevet stroke. Ved 1a = 3 gives 2." : "Compare face, arms, trunk and legs. Count stroke-related loss only. If 1a = 3, score 2.",
    "9": da ? "Brug officielt billed-, benævnelses- og læsemateriale. Vurdér også forståelse. Ved intubation bruges skrift. Ved 1a = 3 gives 3." : "Use official picture, naming and reading materials. Include comprehension. Use writing if intubated. If 1a = 3, score 3.",
    "10": da ? "Brug officiel ordliste eller spontan tale ved svær afasi. Vurdér artikulation særskilt fra sprog." : "Use the official word list or spontaneous speech in severe aphasia. Assess articulation separately from language.",
    "11": da ? "Medtag tidligere fund og ekstinktion ved dobbeltsimultan stimulation. Udtalt halvsidig uopmærksomhed kan alene give 2." : "Include previous findings and extinction on simultaneous stimulation. Profound hemi-inattention alone can score 2.",
  };
  const items: FixedChoiceItem<NihssAnswer>[] = itemsDefinition.map((item) => {
    const reason = item.id === "10" ? (da ? "Intubation eller anden fysisk talehindring" : "Intubation or physical barrier to speech")
      : (da ? "Amputation eller artrodese" : "Amputation or joint fusion") + (item.id.startsWith("5") ? (da ? " ved skulder" : " at shoulder") : item.id.startsWith("6") ? (da ? " ved hofte" : " at hip") : "");
    return {
      id: item.id, title: t(item.titleKey), subtitle: prompts[item.id],
      choices: [
        ...item.options.map((choice) => ({ value: choice.points, label: t(choice.labelKey), badge: String(choice.points) })),
        ...(untestable.has(item.id)?[{value:"UN" as const,label:reason,badge:"UN"}]:[]),
        {value:"incomplete",label:da?"Ikke vurderet · ingen totalscore":"Not assessed · no total"},
      ],
    };
  });
  return (
    <View style={{gap:6}}>
    <Pressable accessibilityRole="link" style={{minHeight:44,justifyContent:"center"}} onPress={()=>void Linking.openURL("https://www.ninds.nih.gov/health-information/stroke/assess-and-treat/nih-stroke-scale").catch(()=>undefined)}>
      <Text style={{color:theme.colors.headingAccent,fontWeight:"700"}}>{da?"NINDS · original vejledning og testmateriale ↗":"NINDS · original instructions and test materials ↗"}</Text>
    </Pressable>
    <FixedChoiceAssessment
      title={t("nihss_title")}
      intro={t("nihss_sub")}
      items={items}
      evaluate={(answers) => {
        const {total,unknown}=assessNihss(answers);
        if(total===null) return {
          score:da?"Ingen totalscore":"No total",
          interpretation:(da?"Kontrollér uafklarede punkter eller modstridende fund":"Review unresolved or conflicting items")+" · "+unknown.join(", "),
          supportingText:da?"Dokumentér årsagen til UN i godkendt journal. Stroke kan ikke udelukkes.":"Document the reason for UN in the approved record. Stroke cannot be excluded.",
        };
        return { score: `${t("nihss_scoreLabel")} ${total}`, interpretation: total===0?t("nihss_noStroke"):t("nihss_result_disclaimer") };
      }}
      reference={reference}
      lang={lang}
    />
    </View>
  );
}
