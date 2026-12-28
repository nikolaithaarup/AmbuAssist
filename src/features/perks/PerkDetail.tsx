import { useState } from "react";
import { Image, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { HomeIcon } from "../../ui/HomeNavigation";
import { PrimaryButton, Screen } from "../../ui/Ui";
import { useCatalogue } from "./catalogue";
import { areaName, categoryName, mapLinks, type Language } from "./directory";
import { Artwork, Contact, Control, c, styles as s } from "./PerkControls";
import { qr } from "./demoQr";

export default function PerkDetail({
  branchId,
  onSelectBranch,
  lang,
  demo,
}: {
  branchId: string;
  onSelectBranch: (id: string) => void;
  lang: Language;
  demo: boolean;
}) {
  const catalogue = useCatalogue(lang, demo);
  const [maps, showMaps] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sample, showSample] = useState(false);
  const [wide, setWide] = useState(false);
  const tr = (da: string, en: string) => (lang === "da" ? da : en);
  const shop = catalogue.find((place) => place.branches.some((b) => b.id === branchId));
  const branch = shop?.branches.find((b) => b.id === branchId);
  if (!shop || !branch)
    return (
      <Screen>
        <Text accessibilityRole="header" aria-level={1} style={s.name}>
          {tr("Tilbuddet er ikke længere tilgængeligt.", "Offer no longer available.")}
        </Text>
      </Screen>
    );
  const date = (value: string) => value.split("-").reverse().join(".");
  const validity = [
    branch.startsOn && tr("Fra ", "From ") + date(branch.startsOn),
    branch.endsOn && tr("Til og med ", "Through ") + date(branch.endsOn),
  ]
    .filter(Boolean)
    .join(" · ");
  const mapLabel = demo
    ? tr("Vis området på kort", "View area on map")
    : tr("Åbn adresse i kort", "Open address in maps");
  const open = (url: string) => {
    setFailed(false);
    void Linking.openURL(url).catch(() => setFailed(true));
  };
  const field = (label: string, content?: string) =>
    content ? (
      <View style={{ gap: 4 }}>
        <Text style={local.heading}>{label}</Text>
        <Text selectable style={s.body}>
          {content}
        </Text>
      </View>
    ) : null;

  return (
    <Screen style={{ paddingVertical: 0 }}>
      <ScrollView
        testID="perks-detail"
        contentContainerStyle={local.detail}
        keyboardShouldPersistTaps="handled"
      >
        <View onLayout={(e) => setWide(e.nativeEvent.layout.width >= 700)} style={{ gap: 14 }}>
          {demo && (
            <View style={s.row}>
              <Text style={s.mark}>DEMO</Text>
              <Text style={[s.small, s.fill]}>
                {tr("Fiktivt tilbud. Kan ikke indløses.", "Fictional offer. Cannot be redeemed.")}
              </Text>
            </View>
          )}
          <View style={[s.row, { gap: 14 }]}>
            <Artwork
              key={branch.id}
              shopId={shop.id}
              branchId={branch.id}
              category={shop.categories[0]}
              size={wide ? 112 : 80}
              demo={demo}
              lang={lang}
              detail
            />
            <View style={[s.fill, { gap: 5 }]}>
              <Text accessibilityRole="header" aria-level={1} style={s.title}>
                {shop.name}
              </Text>
              <Text style={s.small}>{shop.categories.map((cat) => categoryName(cat, lang)).join(" · ")}</Text>
              <View style={[s.row, { gap: 4 }]}>
                <HomeIcon name="pin" size={16} />
                <Text style={[s.link, s.fill]}>{areaName(branch.area, lang)}</Text>
              </View>
            </View>
          </View>
          {shop.branches.length > 1 && (
            <View style={{ gap: 6 }}>
              <Text style={s.label}>{tr("Vælg afdeling", "Choose a branch")}</Text>
              <View style={[s.row, { flexWrap: "wrap" }]}>
                {shop.branches.map((b) => {
                  const area = areaName(b.area, lang);
                  const name = shop.branches.filter((x) => x.area === b.area).length > 1 ? b.address : area;
                  return (
                    <Control
                      key={b.id}
                      label={name}
                      selected={branch.id === b.id}
                      onPress={() => {
                        onSelectBranch(b.id);
                        showMaps(false);
                        setFailed(false);
                        showSample(false);
                      }}
                    >
                      <Text style={[s.label, { flexShrink: 1 }]}>
                        {branch.id === b.id ? "✓  " : ""}
                        {name}
                      </Text>
                    </Control>
                  );
                })}
              </View>
            </View>
          )}
          <Text accessibilityLiveRegion="polite" style={local.offer}>
            {branch.offer}
          </Text>
          <View style={{ flexDirection: wide ? "row" : "column", gap: wide ? 36 : 20 }}>
            <View style={[wide && s.fill, local.stack]}>
              {field(tr("Hvad får jeg?", "What do I get?"), branch.scope)}
              {field(tr("Sådan får du rabatten", "How to claim it"), branch.instructions)}
              {field(tr("Købsform", "Purchase type"), branch.purchase)}
              {field(tr("Begrænsninger", "Restrictions"), branch.restrictions)}
              {field(tr("Gyldighed", "Validity"), validity)}
              {branch.confirmedOn && (
                <Text style={s.small}>
                  {tr("Senest bekræftet ", "Last confirmed ")}
                  {date(branch.confirmedOn)}
                  {demo && " · DEMO"}
                </Text>
              )}
            </View>
            <View style={[wide && s.fill, local.stack]}>
              {field(
                demo ? tr("Fiktiv adresse", "Fictional address") : tr("Adresse", "Address"),
                branch.address,
              )}
              {field(tr("Åbningstider", "Opening hours"), branch.hours)}
              <PrimaryButton label={mapLabel} onPress={() => showMaps(!maps)} />
              {maps && (
                <View style={s.panel}>
                  <Text style={[s.small, { padding: 6 }]}>
                    {tr("Vælg korttjeneste", "Choose a map service")}
                  </Text>
                  {Object.entries(mapLinks(branch, demo)).map(([name, url]) => (
                    <Control plain label={name} key={name} onPress={() => open(url)}>
                      <Text style={s.link}>{name} ↗</Text>
                    </Control>
                  ))}
                </View>
              )}
              {shop.website && (
                <Control
                  plain
                  label={tr("Besøg hjemmeside", "Visit website")}
                  onPress={() => open(shop.website!)}
                >
                  <Text style={s.link}>{tr("Besøg hjemmeside", "Visit website")} ↗</Text>
                </Control>
              )}
              {failed && (
                <Text selectable style={s.small}>
                  {tr(
                    "Linket kunne ikke åbnes. Kopiér adressen ovenfor.",
                    "Could not open link. Copy the address above.",
                  )}
                </Text>
              )}
            </View>
          </View>
          <View style={local.contacts}>
            <Contact lang={lang} place={shop.name + " · " + branch.address} />
            <Contact lang={lang} />
          </View>
          {demo && shop.id === "demo-kaffevagt" && (
            <View style={{ alignItems: "center", gap: 8 }}>
              <Control
                plain
                label={tr("QR-eksempel · DEMO", "Sample QR · DEMO")}
                expanded={sample}
                onPress={() => showSample(!sample)}
              >
                <Text style={s.small}>{tr("QR-eksempel · DEMO", "Sample QR · DEMO")}</Text>
                <HomeIcon name={sample ? "up" : "down"} size={16} />
              </Control>
              {sample && (
                <>
                  <Text style={s.mark}>{tr("DEMO · INGEN GYLDIG RABAT", "DEMO · NO VALID DISCOUNT")}</Text>
                  <Image accessibilityLabel="DEMO" source={{ uri: qr }} style={{ width: 148, height: 148 }} />
                  <Text style={[s.small, { textAlign: "center" }]}>
                    {tr(
                      "Koden giver ingen rabat og beviser ikke din ansættelse.",
                      "This code gives no discount and is not proof of employment.",
                    )}
                  </Text>
                </>
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const local = StyleSheet.create({
  detail: { width: "100%", maxWidth: 840, alignSelf: "center", paddingVertical: 16 },
  heading: { color: c.accentMuted, fontSize: 15, lineHeight: 20, fontWeight: "700" },
  offer: {
    color: c.headingAccent,
    fontSize: 24,
    lineHeight: 29,
    letterSpacing: -0.5,
    fontWeight: "800",
    borderTopColor: c.cardBorder,
    borderTopWidth: 1,
    paddingTop: 16,
    paddingBottom: 2,
  },
  stack: { gap: 14 },
  contacts: {
    borderTopWidth: 1,
    borderTopColor: c.cardBorder,
    paddingTop: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    flexWrap: "wrap",
    columnGap: 12,
  },
});
