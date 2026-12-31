import { useEffect, useState, type ComponentType } from "react";
import { ScrollView } from "react-native";
import { Background } from "../../ui/Background";
import { Screen } from "../../ui/Ui";
import { useT } from "../../i18n/useT";
import { getReference, type ReferenceDoc } from "../../services/referenceService";

type Assessment = ComponentType<{ lang: "da" | "en"; reference: ReferenceDoc | null }>;

// Direct favourites use exactly the same forms and reference keys as the tabs.
export function assessmentRoute(key: string, Content: Assessment) {
  return function AssessmentRoute() {
    const {lang} = useT();
    const [reference, setReference] = useState<ReferenceDoc | null>(null);
    useEffect(()=>{
      let active = true;
      void getReference(key).then(doc=>{if(active)setReference(doc);}).catch(()=>{});
      return ()=>{active=false;};
    },[]);
    return <Background><Screen>
      <ScrollView contentContainerStyle={{gap:8,paddingBottom:16}}>
        <Content lang={lang==="da"?"da":"en"} reference={reference}/>
      </ScrollView>
    </Screen></Background>;
  };
}
