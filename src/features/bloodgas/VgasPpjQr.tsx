import { useDialogInsets } from "../../ui/useDialogInsets";
import { useState } from "react";
import { Image, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { theme } from "../../ui/theme";
import { makeVgasQr } from "./ppjQr";

export function VgasPpjQr({ note, isDa }: { note: string; isDa: boolean }) {
  const dialogInsets = useDialogInsets(16);
  const [open, setOpen] = useState(false);
  const [qrUri, setQrUri] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const { width } = useWindowDimensions();
  const tr = (da: string, en: string) => isDa ? da : en;
  const close = () => { setOpen(false); setQrUri(null); setError(false); };
  const generate = () => {
    try {
      setQrUri(makeVgasQr(note).createDataURL(6, 24));
      setError(false);
    } catch { setError(true); }
  };
  const qrSize = Math.min(340, Math.max(100, width - 72));
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={tr("Vis PPJ QR til test", "Show test PPJ QR")}
      onPress={() => setOpen(true)} style={({ pressed }) => ({
        flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 4, borderRadius: 12, borderWidth: 1,
        borderColor: theme.colors.cardBorder, backgroundColor: theme.colors.card,
        alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1,
      })}>
      <Text style={{ color: theme.colors.text, fontWeight: "800" }}>PPJ QR</Text>
      <Text style={{ color: theme.colors.mutedText, fontSize: 10, fontWeight: "700" }}>TEST</Text>
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "center", alignItems: "center", padding: 16, ...dialogInsets }}>
        <View accessibilityViewIsModal style={{ width: "100%", maxWidth: 440, maxHeight: "90%", backgroundColor: theme.colors.card, borderRadius: 18, padding: 16, gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text accessibilityRole="header" style={{ color: theme.colors.text, fontSize: 19, fontWeight: "900" }}>PPJ QR</Text>
            <Pressable accessibilityRole="button" onPress={close} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}><Text style={{ color: theme.colors.accentMuted, fontWeight: "800" }}>{tr("Luk", "Close")}</Text></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
            <Text style={{ color: theme.colors.warn, fontWeight: "800" }}>{tr("Kun anonymiseret test - ikke til patientjournal.", "De-identified test only - not for patient records.")}</Text>
            {qrUri ? <>
              <View style={{ alignSelf: "center", backgroundColor: "#fff", borderRadius: 8, overflow: "hidden" }}>
                <Image accessibilityLabel={tr("QR-kode med testværdier", "QR code containing test readings")} source={{ uri: qrUri }} resizeMode="contain" style={{ width: qrSize, maxWidth: "100%", height: qrSize }} />
              </View>
              <Text style={{ color: theme.colors.text, textAlign: "center" }}>{tr("Scan i et PPJ-testnotat og kontrollér den indsatte tekst.", "Scan into a PPJ test note and check the inserted text.")}</Text>
            </> : <Text style={{ color: theme.colors.text }}>{tr("Kontrollér alle værdier og enheder mod apparatet, før du viser QR-koden.", "Check every reading and unit against the analyser before displaying the QR code.")}</Text>}
            <Text selectable style={{ color: theme.colors.text, fontSize: 14, lineHeight: 21 }}>{note}</Text>
            {error && <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>{tr("QR kunne ikke genereres. Prøv igen.", "Could not generate QR. Try again.")}</Text>}
            {!qrUri && <Pressable accessibilityRole="button" onPress={generate} style={{ backgroundColor: theme.colors.accentSurface, borderRadius: 12, minHeight: 48, justifyContent: "center", alignItems: "center", padding: 8 }}>
              <Text style={{ color: theme.colors.text, fontWeight: "800" }}>{tr("Kontrolleret · Vis QR", "Checked · Show QR")}</Text>
            </Pressable>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}
