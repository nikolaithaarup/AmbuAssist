import { useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useT } from "../../src/i18n/useT";
import { Screen } from "../../src/ui/Ui";
import { theme } from "../../src/ui/theme";

// Static QR payload: "AmbuAssist DEMO - Ingen gyldig rabat".
const qr = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAN4AAADeAQAAAAB6HIMaAAABoklEQVR4nO2Ywa3bQAxEn8wF/nHVQUrh78AlBelsVUoKMLA6GqAwOazsOMF3/r+JAUxIB2kuo8FwyNUkntZ2eo7BC3yBx4FIw7luatax7uoAJkU6tifAJHW26fs2+3Wm4PsnpGNbANbZLmid7TLDopUJP4rQl0EPvFR9DB5B6B/gNC/bTKzvWQh9UAWgihWLxUQR5YIGkI7tQyb0+wVJMwHdao8vNbu9ycl29Bd4gKkBppZS2xNgHdOPuL0ytet8KKHnJUnd1TE1qd0nWkptkRS4pKiK2tShtqhKy5YqcGqjNpOSZ0LgJpl0bzEpp7Zl3LGeWc/bRBQCyuV8FKFPtbWOqQVjXfTdwBm1RbsBXH3krayTeToMMQMPoGrMspS+3TNB3alNGrHQLDFbdY/aftsVMvuWOlYadnnz7gkPO5h094Al7jJgZAJA1VgS0mpr2rvMuo9Hak5tH8+852uhxLJNACUSzrK/weuM1OznexZCf9b9jANILfAYEZHRCSeAqgDwbeat89aX7ZviSEJP6+HMyxhkjG0ho7bT62/zC/wPwV9FroPy+S3rbAAAAABJRU5ErkJggg==";
const c = theme.colors;

export default function CrewPerks() {
  const { lang } = useT();
  const tr = (da: string, en: string) => lang === "da" ? da : en;
  const filters = [tr("Alle", "All"), tr("Mad", "Food"), tr("Drikke", "Drinks"), tr("Bageri", "Bakery")];
  const places = [
    {
      name: "Kaffevagt 42", icon: "☕", tint: "#FFDAAB", category: 2,
      location: "0,4 km · Østerbro", hours: "06–20",
      offer: tr("20 % på alle varme drikke", "20% off all hot drinks"),
      method: tr("QR-kode", "QR code"), kind: "qr",
      instruction: tr("Lad personalet scanne koden inden betaling.", "Ask staff to scan the code before you pay."),
    },
    {
      name: "Pitabrødristeren", icon: "🥙", tint: "#BDE2BE", category: 1,
      location: "1,2 km · Nørrebro", hours: "11–23",
      offer: tr("15 kr. i rabat på en pitamenu", "Save DKK 15 on a pita meal"),
      method: tr("Uniform eller ID", "Uniform or ID"), kind: "id",
      instruction: tr("Bed om mandskabsrabat, når du bestiller. Er du ikke i uniform, så vis dit tjeneste-ID.", "Ask for the crew discount when ordering. If out of uniform, show your staff ID."),
    },
    {
      name: "Dej & Døgnvagt", icon: "🥐", tint: "#F6D0BC", category: 3,
      location: "2,6 km · Nordhavn", hours: "05–17",
      offer: tr("Gratis croissant ved køb af kaffe", "Free croissant with coffee"),
      method: tr("Vis symbol", "Show symbol"), kind: "symbol",
      instruction: tr("Vis stjernen ved kassen. Gælder én croissant pr. person.", "Show the star at checkout. One croissant per person."),
    },
    {
      name: "Natbid 07", icon: "🍕", tint: "#D3D7FF", category: 1,
      location: "3,8 km · Frederiksberg", hours: "16–02",
      offer: tr("10 % på pizza til afhentning", "10% off takeaway pizza"),
      method: tr("Rabatkode", "Discount code"), kind: "code",
      instruction: tr("Oplys koden, når du bestiller telefonisk. Gælder kun ved afhentning.", "Give the code when ordering by phone. Collection only."),
    },
  ];
  const [filter, setFilter] = useState(0);
  const [selected, select] = useState<typeof places[number] | null>(null);
  const close = () => select(null);
  return (
    <Screen>
      <ScrollView contentContainerStyle={s.list}>
        <Text style={s.label}>{tr("MAD OG DRIKKE", "FOOD & DRINK")}</Text>
        <Text accessibilityRole="header" style={s.heading}>{tr("I nærheden", "Nearby")}</Text>
        <Text style={s.meta}>{tr("Demo · Alle steder, afstande og tilbud er fiktive.", "Demo · All venues, distances and offers are fictional.")}</Text>
        <View style={s.filters}>
          {filters.map((name, i) => (
            <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: filter === i }}
              onPress={() => setFilter(i)} style={[s.chip, filter === i && s.active]}>
              <Text style={[s.bold, filter === i && s.dark]}>{name}</Text>
            </Pressable>
          ))}
        </View>
        {places.filter(p => !filter || p.category === filter).map(p => (
          <Pressable key={p.kind} accessibilityRole="button" onPress={() => select(p)}
            style={({ pressed }) => [s.card, pressed && { backgroundColor: c.interactive }]}>
            <View style={s.row}>
              <View style={[s.icon, { backgroundColor: p.tint }]}><Text style={{ fontSize: 24 }}>{p.icon}</Text></View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.name}>{p.name}</Text>
                <Text style={s.meta}>{p.location} · {p.hours}</Text>
              </View>
            </View>
            <Text style={[s.offer, { color: p.tint }]}>{p.offer}</Text>
            <View style={s.footer}>
              <Text style={s.meta}>{p.method}</Text>
              <Text style={s.bold}>{tr("Vis rabat", "View offer")}  ›</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <Modal visible={!!selected} transparent animationType="fade" onRequestClose={close}>
        <View style={s.overlay}>
          {selected && <ScrollView style={s.ticket} contentContainerStyle={s.inner}>
            <Text style={s.label}>AMBUASSIST  /  DEMO</Text>
            <Text style={[s.heading, s.center]}>{selected.name}</Text>
            <Text style={[s.offer, s.center, { color: selected.tint }]}>{selected.offer}</Text>
            {selected.kind === "qr" && <Image accessibilityLabel="Demo QR" source={{ uri: qr }} style={{ width: 222, maxWidth: "100%", aspectRatio: 1 }} />}
            {selected.kind === "symbol" && <Text style={{ fontSize: 92, color: c.headingAccent }}>★</Text>}
            {selected.kind === "code" && <Text style={s.code}>DEMO10</Text>}
            <Text style={s.bold}>{selected.method}</Text>
            <Text style={[s.meta, s.center]}>{selected.instruction}</Text>
            <Text style={[s.label, s.center]}>{tr("Kun demo · Kan ikke indløses", "Demo only · Cannot be redeemed")}</Text>
            <Pressable accessibilityRole="button" onPress={close} style={[s.chip, s.active, { alignSelf: "stretch" }]}>
              <Text style={[s.bold, s.dark]}>{tr("Luk", "Close")}</Text>
            </Pressable>
          </ScrollView>}
        </View>
      </Modal>
    </Screen>
  );
}

const s = StyleSheet.create({
  list: { width: "100%", maxWidth: 560, alignSelf: "center", gap: 10, paddingVertical: 16 },
  heading: { color: c.text, fontSize: 27, fontWeight: "800" },
  label: { color: c.headingAccent, fontWeight: "800", letterSpacing: 1, fontSize: 13 },
  meta: { color: c.mutedText, fontSize: 14, lineHeight: 20 },
  bold: { color: c.text, fontWeight: "700" },
  dark: { color: c.onAccent },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 4 },
  chip: { borderRadius: 16, minHeight: 44, paddingHorizontal: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.interactive },
  active: { backgroundColor: c.accentMuted },
  card: { backgroundColor: c.cardElevated, padding: 16, gap: 12, borderWidth: 1, borderColor: c.cardBorder, borderRadius: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 46, height: 46, borderRadius: 14, justifyContent: "center", alignItems: "center" },
  name: { color: c.text, fontWeight: "700", fontSize: 17 },
  offer: { fontSize: 19, fontWeight: "800" },
  footer: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, paddingTop: 10, borderTopWidth: 1, borderColor: c.cardBorder },
  overlay: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(0,0,0,0.76)", padding: 18 },
  ticket: { flexGrow: 0, width: "100%", maxWidth: 400, maxHeight: "88%", borderRadius: 24, backgroundColor: c.topTone },
  inner: { alignItems: "center", padding: 22, gap: 16 },
  center: { textAlign: "center" },
  code: { color: c.text, fontWeight: "800", fontSize: 32, letterSpacing: 4, padding: 14, backgroundColor: c.backgroundBase, borderRadius: 12 },
});
