import Constants from "expo-constants";
import { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { useAuth } from "../../auth/AuthProvider";
import { useSettings } from "../../state/settings";
import { theme } from "../../ui/theme";
export default function HomeAccountSettings() {
  const { state, logout, refresh } = useAuth();
  const { settings } = useSettings();
  const da = settings.language === "da";
  const [confirm, setConfirm] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(false);
  const offline = state.status === "authorized" && state.session.assurance === "offline-cache";
  const button = (label: string, onPress: () => void) => <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={{ minHeight: 48, justifyContent: "center", borderWidth: 1, borderColor: theme.colors.cardBorder, borderRadius: 12, paddingHorizontal: 12 }}><Text style={{ color: theme.colors.text, fontWeight: "700" }}>{label}</Text></Pressable>;
  return <View style={{ gap: 8 }} testID="home-account-settings">
    <Text style={{ color: theme.colors.headingAccent, fontWeight: "700", marginTop: 16 }}>{da ? "KONTO" : "ACCOUNT"}</Text>
    <Text style={{ color: theme.colors.text }}>{offline ? (da ? "Offlineadgang" : "Offline access") : (da ? "Adgang registreret på enheden" : "Access registered on this device")}</Text>
    {Platform.OS === "web" && button(da ? "Kontrollér adgang" : "Check access", () => { void refresh(); })}
    {confirm ? <><Text style={{ color: theme.colors.text }}>{da ? "Vil du logge ud af denne enhed? Ved manglende forbindelse afsluttes adgangen her med det samme, og Portal-log ud gennemføres ved næste forbindelse." : "Sign out of this device? Without a connection, local access ends immediately and Portal sign-out completes when connectivity returns."}</Text>{button(da ? "Bekræft log ud" : "Confirm sign out", () => { setBusy(true); setError(false); void logout().catch(() => setError(true)).finally(() => setBusy(false)); })}{button(da ? "Annullér" : "Cancel", () => setConfirm(false))}</> : button(da ? "Log ud" : "Sign out", () => setConfirm(true))}
    {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.danger }}>{da ? "Kunne ikke logge ud. Prøv igen med forbindelse." : "Could not sign out. Retry with a connection."}</Text> : null}
    <Text style={{ color: theme.colors.mutedText, marginTop: 8 }}>AmbuAssist · v{Constants.expoConfig?.version ?? "–"}</Text>
  </View>;
}
