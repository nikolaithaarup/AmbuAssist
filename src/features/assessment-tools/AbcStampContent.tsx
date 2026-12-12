import { Text, View } from "react-native";
import type { ReferenceDoc } from "../../services/referenceService";
import { ToolSurface } from "../../ui/ToolSurface";
import { theme } from "../../ui/theme";
import { Subtle, Title } from "../../ui/Ui";
import { AssessmentReferenceCards } from "../assessment-flow/AssessmentReferenceCards";

const sourceUrl = "https://www.mvhospital.dk/job-og-uddannelse/alt-om-praktik/praktik-i-psykiatri/laeringsredskaber-til-elever-og-studerende-i-psykiatrisk-speciale/abc-stamp-recovery-og-chime-samt-isbar";
const helpSheetUrl = "https://app-rsjdxp-cms-prod-001.azurewebsites.net/media/wqfhuodp/hjaelpeark-abc-stamp.docx";

const observations = [
  { id: "appearance", letter: "A", da: ["Fremtoning", "Hvordan fremtræder personen? Se fx på påklædning, soignering og tegn på påvirkning."], en: ["Appearance", "How does the person present? Notice their dress, grooming and any signs of intoxication."] },
  { id: "behaviour", letter: "B", da: ["Adfærd", "Hvordan opfører personen sig? Se fx efter uro, aggression, frygt eller manglende samarbejde."], en: ["Behaviour", "How does the person behave? Notice agitation, aggression, fear or difficulty cooperating."] },
  { id: "cognition", letter: "C", da: ["Kognition", "Er personen orienteret, og hvordan forstår vedkommende situationen?"], en: ["Cognition", "Is the person oriented, and how do they understand the situation?"] },
  { id: "speech", letter: "S", da: ["Tale", "Lyt til tempo, lydstyrke og tydelighed."], en: ["Speech", "Listen to speed, volume and clarity."] },
  { id: "thought", letter: "T", da: ["Tanker", "Hvordan hænger tankerne sammen? Lyt fx efter tankemylder, vrangforestillinger eller selvmordstanker."], en: ["Thought", "How are thoughts organised? Listen for racing thoughts, delusions or thoughts of suicide."] },
  { id: "affect", letter: "A", da: ["Affekt", "Hvilke følelser kommer til udtryk, og hvordan ændrer de sig med samtalen?"], en: ["Affect", "What emotions are observable, and how do they change during the conversation?"] },
  { id: "mood", letter: "M", da: ["Stemningsleje", "Hvordan beskriver personen selv sit humør og sine følelser?"], en: ["Mood", "How does the person describe their own mood and feelings?"] },
  { id: "perception", letter: "P", da: ["Perception", "Spørg til hallucinationer: fx lyd, syn, berøring eller lugt."], en: ["Perception", "Ask about hallucinations, for example sounds, sights, touch or smells."] },
] as const;

const disclaimer = {
  da: "Observationsstøtte, ikke en score. Følg jeres lokale præhospitale vejledning.",
  en: "Observation aid, not a score. Follow your local prehospital guidance.",
};
const sources = [
  {
    id: "abcstamp-region-sjaelland",
    title: { da: "Region Sjælland: ABC-STAMP", en: "Region Zealand: ABC-STAMP" },
    subtitle: { da: "Psykiatrisk undervisningsmateriale, ikke en lokal ambulanceinstruks.", en: "Psychiatric education material, not a local ambulance protocol." },
    url: { da: sourceUrl, en: sourceUrl },
  },
  {
    id: "abcstamp-region-sjaelland-worksheet",
    title: { da: "ABC-STAMP: Region Sjællands hjælpeark", en: "ABC-STAMP: Region Zealand worksheet" },
    subtitle: { da: "Uddybende beskrivelse af de otte observationsområder.", en: "A more detailed description of the eight observation areas." },
    url: { da: helpSheetUrl, en: helpSheetUrl },
  },
] satisfies ReferenceDoc["sources"];

export default function AbcStampContent({ lang, reference }: { lang: "en" | "da"; reference: ReferenceDoc | null }) {
  const localReference: ReferenceDoc = {
    key: "abcstamp",
    version: 1,
    updatedAt: "",
    ...reference,
    disclaimer,
    sourcesSub: {
      da: "De otte observationsområder er baseret på Region Sjællands undervisningsmateriale.",
      en: "The eight observation areas follow Region Zealand’s educational material.",
    },
    sources: [...sources, ...(reference?.sources ?? []).filter((entry) => !!(entry.url?.[lang] || entry.url?.en))],
  };

  return (
    <View testID="abcstamp-observation-guide" style={{ width: "100%", maxWidth: 780, alignSelf: "center", gap: 9 }}>
      <View style={{ gap: 2, paddingHorizontal: 2 }}>
        <Title style={{ fontSize: 17, lineHeight: 22 }}>ABC-STAMP</Title>
        <Subtle style={{ fontSize: 13, lineHeight: 18 }}>{disclaimer[lang]}</Subtle>
      </View>
      {observations.map(({ id, letter, ...labels }) => (
        <ToolSurface key={id} testID={`abcstamp-${id}`} tone="accent" style={{ gap: 2, paddingVertical: 5 }}>
          <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: 16, lineHeight: 21, fontWeight: "900" }}>{`${letter} · ${labels[lang][0]}`}</Text>
          <Subtle style={{ fontSize: 14, lineHeight: 20 }}>{labels[lang][1]}</Subtle>
        </ToolSurface>
      ))}
      <AssessmentReferenceCards reference={localReference} lang={lang} />
    </View>
  );
}
