import { useMemo, useRef, useState } from "react";
import { ScrollView, Text, View, Switch } from "react-native";
import type { ScrollView as ScrollViewType } from "react-native";

import { interpretAcidBase } from "../../../../src/domain/bloodgas/acidBase";
import { findInfectionPatterns } from "../../../../src/domain/bloodgas/infection";
import { findBloodGasPatterns } from "../../../../src/domain/bloodgas/patterns";
import { ResultSection, VgasPo2Caution } from "../../../../src/features/bloodgas/BloodGasPresentation";
import { VgasScanner } from "../../../../src/features/bloodgas/VgasScanner";
import { applyConfirmedScan } from "../../../../src/features/bloodgas/scanCandidates";
import { BloodGasInputCard } from "../../../../src/features/bloodgas/BloodGasInputCard";
import { GroupedBloodGasInput } from "../../../../src/features/bloodgas/GroupedBloodGasInput";
import { getFormSummary } from "../../../../src/features/bloodgas/inputGroups";
import { makeEmptyBloodGasFormValues, parseBloodGasFormValues, validateBloodGasField } from "../../../../src/features/bloodgas/helpers";
import type { BloodGasFieldKey, BloodGasFormValues } from "../../../../src/features/bloodgas/types";
import { useT } from "../../../../src/i18n/useT";
import type { Key } from "../../../../src/i18n/strings";
import { useSettings } from "../../../../src/state/settings";
import { Background } from "../../../../src/ui/Background";
import { CollapsibleCard } from "../../../../src/ui/CollapsibleCard";
import { PrimaryButton, ResponsiveColumn, ResponsiveColumns, Screen, Subtle } from "../../../../src/ui/Ui";
import { theme } from "../../../../src/ui/theme";

export default function PatternsPage() {
  const { t } = useT();
  const { settings } = useSettings();
  const isDa = settings.language === "da";
  const scrollRef = useRef<ScrollViewType>(null);
  const [form, setForm] = useState<BloodGasFormValues>(makeEmptyBloodGasFormValues());
  const [submitted, setSubmitted] = useState(false);
  const [reviewPending, setReviewPending] = useState(false);
  const [scanTest, setScanTest] = useState(false);
  const [nitrite, setNitrite] = useState(false);
  const [leukocytes, setLeukocytes] = useState(false);
  const bounds = (Object.keys(form) as BloodGasFieldKey[]).filter(key => validateBloodGasField(key, form[key]) === "bounded");

  const values = useMemo(() => parseBloodGasFormValues(form), [form]);
  const formSummary = useMemo(() => getFormSummary(form), [form]);
  const patternCodes = useMemo(() => findBloodGasPatterns(values).filter(code => !["bg_pattern_hypoxemia", "bg_pattern_low_so2", "bg_pattern_hhs", "bg_pattern_dehydration"].includes(code)), [values]);
  const infectionCodes = useMemo(() => findInfectionPatterns(values, nitrite, leukocytes).filter(code => code !== "bg_infection_stress_hyperglycemia"), [values, nitrite, leukocytes]);
  const acidBaseResult = useMemo(() => interpretAcidBase(values), [values]);
  const patterns = patternCodes.map((code) => t(code as Key));
  const infection = infectionCodes.map((code) => t(code as Key));
  const acidBase = patternCodes.filter((code) => /acidosis|dka/.test(code)).map((code) => t(code as Key));
  const electrolytesRenal = patternCodes.filter((code) => /hyponatremia|renal/.test(code)).map((code) => t(code as Key));

  const onChange = (key: BloodGasFieldKey, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setSubmitted(false);
  };

  const assess = () => {
    if (reviewPending || scanTest) return;
    setSubmitted(true);
    if (!formSummary.issues) setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
  };

  const concise = [...new Set([...patterns, ...infection])];

  return <Background><Screen>
    <ScrollView ref={scrollRef} contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
      <ResponsiveColumns>
        <ResponsiveColumn>
          <View style={{ gap: 12 }}>
            <VgasScanner isDa={isDa} form={form} onConfirm={confirmed => { setForm(applyConfirmedScan(makeEmptyBloodGasFormValues(), confirmed)); setScanTest(true); setNitrite(false); setLeukocytes(false); setSubmitted(false); }} onReviewState={pending => { setReviewPending(pending); setSubmitted(false); }} />
            {!reviewPending && <><GroupedBloodGasInput values={form} onChange={onChange} isDa={isDa} excludeCrp flat />
            <BloodGasInputCard values={form} onChange={onChange} fields={["crp"]} title="CRP" compact />
            {!scanTest && <CollapsibleCard title={isDa ? "Urinstix (valgfrit)" : "Urine dipstick (optional)"}><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={{color:theme.colors.text}}>{t("bg_label_nitrite")}</Text><Switch value={nitrite} onValueChange={v=>{setNitrite(v);setSubmitted(false);}} /></View><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={{color:theme.colors.text}}>{t("bg_label_leukocytes")}</Text><Switch value={leukocytes} onValueChange={v=>{setLeukocytes(v);setSubmitted(false);}} /></View></CollapsibleCard>}</> }
            {!reviewPending && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Text style={{ color: theme.colors.accentMuted, fontWeight: "700" }}>{isDa ? `${formSummary.entered} indtastet` : `${formSummary.entered} entered`}</Text>
              {formSummary.issues ? <Text style={{ color: theme.colors.danger, fontWeight: "800" }}>{isDa ? `${formSummary.issues} skal kontrolleres` : `${formSummary.issues} need checking`}</Text> : null}
            </View>}
            {!reviewPending && !scanTest && <PrimaryButton label={isDa ? "Vurdér prøvesvar" : "Assess results"} onPress={assess} />}
            {scanTest && !reviewPending && <><Subtle>{isDa ? "Testaflæsning · ingen klinisk vurdering." : "Test reading · no clinical assessment."}</Subtle><PrimaryButton label={isDa ? "Ny prøve" : "New sample"} onPress={() => { setForm(makeEmptyBloodGasFormValues()); setScanTest(false); setNitrite(false); setLeukocytes(false); setSubmitted(false); }} /></>}
            {!reviewPending && bounds.length > 0 && <Subtle>{isDa ? "Grænseværdier er bevaret, men ikke med i talbaseret vurdering. Resultatet er ufuldstændigt." : "Measurement limits are retained but excluded from numeric assessment. Results are incomplete."} {bounds.map(key => key + ": " + form[key]).join(" · ")}</Subtle>}
            {submitted && formSummary.issues ? <Text style={{ color: theme.colors.danger, fontWeight: "800" }}>{isDa ? "Ret markerede værdier før vurdering." : "Correct marked values before assessment."}</Text> : null}
            {submitted && !formSummary.issues && formSummary.entered === 0 ? <Text style={{ color: theme.colors.danger, fontWeight: "800" }}>{isDa ? "Indtast mindst én værdi." : "Enter at least one value."}</Text> : null}
          </View>
        </ResponsiveColumn>

        <ResponsiveColumn>
          {submitted && !reviewPending && !scanTest && !formSummary.issues && formSummary.entered > 0 ? <View style={{ gap: 12 }}>
            <View style={{ gap: 8, paddingTop: 2 }}>
              {concise.length ? concise.map((item, index) => <Text key={`${item}-${index}`} style={{ color: theme.colors.text, lineHeight: 21 }}>• {item}</Text>) : <Subtle>{isDa ? "Ingen mønstre fundet ud fra indtastede præcise værdier. Det udelukker ikke sygdom." : "No patterns found from the entered exact values. This does not exclude illness."}</Subtle>}
            </View>

            <ResultSection label={isDa ? "Supplér efter klinisk behov" : "Consider further assessment"}>
              <Text style={{ color: theme.colors.mutedText, lineHeight: 20 }}>{isDa ? "Sammenhold med ABCDE, vitalparametre, anamnese og udvikling. Overvej blodketoner ved mistanke om hyperglykæmisk krise, og følg lokale retningslinjer." : "Correlate with ABCDE, vital signs, history and clinical progression. Consider blood ketones when hyperglycaemic crisis is suspected, and follow local protocols."}</Text>
            </ResultSection>
            <CollapsibleCard title={isDa ? "Syre-base" : "Acid-base"}>
              <ResultSection label={isDa ? "Fund" : "Findings"}>{acidBaseResult && <View style={{gap:5}}><Text style={{color:theme.colors.text,fontWeight:"800"}}>{t(acidBaseResult.summaryCode as Key)}</Text><Text style={{color:theme.colors.mutedText}}>{t(acidBaseResult.compensationCode as Key)}</Text>{!!acidBaseResult.severityCode && <Text style={{color:theme.colors.danger}}>{t(acidBaseResult.severityCode as Key)}</Text>}</View>}{acidBase.length ? acidBase.map((item, i) => <Text key={i} style={{ color: theme.colors.mutedText, lineHeight: 20 }}>• {item}</Text>) : !acidBaseResult && <Subtle>{isDa ? "Ingen tydelige syre-base-mønstre." : "No clear acid-base patterns."}</Subtle>}</ResultSection>
            </CollapsibleCard>

            <CollapsibleCard title={isDa ? "VGAS og iltning" : "VGAS and oxygenation"}><VgasPo2Caution /></CollapsibleCard>

            <CollapsibleCard title={isDa ? "Elektrolytter og nyretal" : "Electrolytes and renal markers"}>{electrolytesRenal.length ? electrolytesRenal.map((item, i) => <Text key={i} style={{ color: theme.colors.mutedText, lineHeight: 20 }}>• {item}</Text>) : <Subtle>{isDa ? "Ingen tydelige fund." : "No clear findings."}</Subtle>}</CollapsibleCard>

            <CollapsibleCard title={isDa ? "CRP / infektion" : "CRP / infection"}>
              {infection.length ? infection.map((item, i) => <Text key={i} style={{ color: theme.colors.mutedText, lineHeight: 20 }}>• {item}</Text>) : <Subtle>{isDa ? "CRP alene kan ikke afgøre infektionstype eller behandlingsbehov." : "CRP alone cannot determine infection type or treatment need."}</Subtle>}
            </CollapsibleCard>
          </View> : null}
        </ResponsiveColumn>
      </ResponsiveColumns>
    </ScrollView>
  </Screen></Background>;
}
