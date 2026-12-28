import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";
import { Platform, Text, View } from "react-native";
import { Background } from "../src/ui/Background";
import CrewPerks from "../src/features/perks/CrewPerks";
import PerkDetail from "../src/features/perks/PerkDetail";
import { Control, styles as s, c } from "../src/features/perks/PerkControls";
import { isDemo } from "../src/features/perks/mode";
import type { Language } from "../src/features/perks/directory";

// The static export always renders the Danish list. Match that HTML during hydration,
// then read the actual link. Client-side navigation can use its params immediately.
const subscribe = () => () => {};
const client = () => true;
const server = () => false;

// The presenter has no Portal session, settings, analytics or protected navigator.
// Only the fictional branch ID and display language can enter browser history.
export default function CrewDemo() {
  const params = useLocalSearchParams<{ id?: string; language?: string }>();
  const hydrated = useSyncExternalStore(subscribe, client, server);
  const { id, language } = hydrated ? params : {};
  const router = useRouter();
  const lang: Language = language === "en" ? "en" : "da";
  const da = lang === "da";
  useEffect(() => {
    if (!isDemo || Platform.OS !== "web" || !hydrated) return;
    document.getElementById("synapse-startup")?.remove();
    document.documentElement.lang = lang;
    document.title = da ? "Mandskabsfordele · DEMO · AmbuAssist" : "Crew perks · DEMO · AmbuAssist";
  }, [da, lang, hydrated]);
  if (!isDemo || Platform.OS !== "web") return null;
  const back = id ? (da ? "Alle steder" : "All places") : "AmbuAssist";
  return (
    <Background>
      <View role="main" style={{ flex: 1, minHeight: 0 }}>
        <View
          style={[
            s.row,
            {
              width: "100%",
              alignSelf: "center",
              maxWidth: id ? 888 : 1028,
              paddingHorizontal: 13,
              justifyContent: "space-between",
              paddingTop: 4,
            },
          ]}
        >
          <Control
            testID="demo-back"
            label={back}
            plain
            style={{ paddingHorizontal: 8 }}
            onPress={() => {
              if (!id) window.location.assign("/");
              else if (router.canGoBack()) router.back();
              else router.replace({ pathname: "/crew-demo", params: { language: lang } });
            }}
          >
            <Text style={[s.link, { fontSize: 16 }]}>‹ {back}</Text>
          </Control>
          <Control
            plain
            label={da ? "English" : "Dansk"}
            onPress={() => router.setParams({ language: da ? "en" : "da" })}
          >
            <Text style={[s.label, { color: c.mutedText }]}>{da ? "English" : "Dansk"}</Text>
          </Control>
        </View>
        {id ? (
          <PerkDetail branchId={id} lang={lang} demo onSelectBranch={(id) => router.setParams({ id })} />
        ) : (
          <CrewPerks
            lang={lang}
            demo
            standalone
            onOpen={(branchId) =>
              router.push({ pathname: "/crew-demo", params: { id: branchId, language: lang } })
            }
          />
        )}
      </View>
    </Background>
  );
}
