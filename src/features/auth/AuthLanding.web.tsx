import { isReviewBuild } from "../../auth/reviewSession";
import { ToolActionButton } from "../../ui/ToolSurface";
import { isDemo } from "../perks/mode";
import { Redirect } from "expo-router";
import { useState } from "react";
import { preparePortalLogin } from "../../auth/portalSession";
import { Image, Pressable, View } from "react-native";
import StartupSplash from "../../ui/StartupSplash";

import { useAuth } from "../../auth/AuthProvider";
import { Background } from "../../ui/Background";
import { theme } from "../../ui/theme";
import { Card, Screen, Subtle, Title } from "../../ui/Ui";

export default function AuthLanding() {
  const { state, refresh, portalLoginUrl } = useAuth();
  const [opening, setOpening] = useState(false);
  const [loginError, setLoginError] = useState(false);
  if (state.status === "authorized") return <Redirect href="/home" />;
  if (state.status === "checking") return <StartupSplash />;

  const openPortal = async () => {
    if (opening) return;
    setOpening(true); setLoginError(false);
    try { await preparePortalLogin(); window.location.assign(portalLoginUrl()); }
    catch { setLoginError(true); setOpening(false); }
  };

  return (
    <Background variant="home">
      <Screen style={{ justifyContent: "center", alignItems: "center" }}>
        <View style={{ width: "100%", maxWidth: 520, alignItems: "center" }}>
          <Image source={require("../../../assets/her-icon.png")} style={{ width: 96, height: 96, opacity: 0.95 }} resizeMode="contain" />
          <Image source={require("../../../assets/ambuassist-logo.png")} style={{ width: "100%", maxWidth: 440, height: 82, marginTop: -12 }} resizeMode="contain" />
          <Card style={{ width: "100%", padding: 20, gap: 14 }}>
            {isReviewBuild ? <>
              <Title style={{ fontSize: 22 }}>Beskyttet test</Title>
              <Subtle>Prøv Mandskabsfordele og Visitation i 30 minutter. Brug kun testadresser. Tilbud og stemmer er fiktive.</Subtle>
              <Subtle>Kun til gennemgang. Opkald er slået fra, og testen giver ingen adgang til Portal.</Subtle>
              {state.status === "error" && <Subtle>{state.message}</Subtle>}
              <ToolActionButton label="Start test" onPress={() => void refresh()} />
            </> : <>
              <Title style={{ fontSize: 22 }}>{state.status === "forbidden" ? "AmbuAssist-adgang mangler" : state.status === "error" ? "Adgang kunne ikke kontrolleres" : "Velkommen til AmbuAssist"}</Title>
              <Subtle>{state.status === "forbidden" ? "Fortsæt for at kontrollere din adgang. Tilbagekaldt adgang kræver hjælp fra administratoren." : state.status === "error" ? state.message : "Log ind med din arbejdsmail for at bruge AmbuAssist."}</Subtle>
              <Pressable accessibilityRole="button" accessibilityLabel={state.status === "error" ? "Prøv adgangskontrol igen" : "Log ind i AmbuAssist"} disabled={opening} accessibilityState={{ disabled: opening }} onPress={state.status === "error" ? refresh : openPortal} style={({ pressed }) => ({ minHeight: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.accentSurface, borderWidth: 1, borderColor: theme.colors.cardBorder, opacity: pressed ? 0.78 : 1 })}>
                <Title style={{ fontSize: 16 }}>{opening ? "Kontrollerer…" : state.status === "error" ? "Prøv igen" : "Fortsæt"}</Title>
              </Pressable>
              {isDemo && <Pressable accessibilityRole="button" onPress={() => window.location.assign("/crew-demo")}
                style={{ minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.accentMuted }}>
                <Title style={{ fontSize: 16, color: theme.colors.onAccent }}>Prøv Mandskabsfordele · DEMO</Title>
              </Pressable>}
              {loginError ? <Subtle>Kunne ikke afslutte tidligere log ud hos SynapsePortal. Kontrollér forbindelsen og prøv igen.</Subtle> : null}
            </>}
          </Card>
        </View>
      </Screen>
    </Background>
  );
}
