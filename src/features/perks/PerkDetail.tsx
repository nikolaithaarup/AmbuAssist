import { useState } from "react";
import { Image, Linking, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { HomeIcon } from "../../ui/HomeNavigation";
import { Screen } from "../../ui/Ui";
import { ToolActionButton, ToolSectionLabel, ToolSurface } from "../../ui/ToolSurface";
import { CollapsibleCard } from "../../ui/CollapsibleCard";
import { theme } from "../../ui/theme";
import { useCatalogue } from "./catalogue";
import { areaName, categoryName, mapLinks, type Branch, type Language } from "./directory";
import { Artwork, Contact, Control, c, styles as s } from "./PerkControls";
import { qr } from "./demoQr";
import { DemoOfferFeedback } from "./OfferFeedback";

export default function PerkDetail({
  branchId,
  onSelectBranch,
  lang,
  demo,
  footer,
  renderLiveFeedback,
}: {
  branchId: string;
  onSelectBranch: (id: string) => void;
  lang: Language;
  demo: boolean;
  footer?: React.ReactNode;
  renderLiveFeedback?: (branch: Branch) => React.ReactNode;
}) {
  const catalogue = useCatalogue(lang, demo);
  const [maps, showMaps] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sample, showSample] = useState(false);
  const [wide, setWide] = useState(false);
  const { fontScale } = useWindowDimensions();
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
      <View style={{ gap: theme.spacing.xxs }}>
        <ToolSectionLabel>{label}</ToolSectionLabel>
        <Text selectable style={s.body}>
          {content}
        </Text>
      </View>
    ) : null;

  return (
    <Screen style={{ paddingTop: 0, paddingBottom: 0 }}>
      <ScrollView
        testID="perks-detail"
        contentContainerStyle={local.detail}
        keyboardShouldPersistTaps="handled"
      >
        <View
          onLayout={(e) => setWide(e.nativeEvent.layout.width >= 700 * Math.max(fontScale, 1))}
          style={{ gap: theme.spacing.sm }}
        >
          {demo && (
            <View style={s.row}>
              <Text style={s.mark}>DEMO</Text>
              <Text style={[s.small, s.fill]}>
                {tr("Fiktivt tilbud. Kan ikke indløses.", "Fictional offer. Cannot be redeemed.")}
              </Text>
            </View>
          )}
          <View style={[s.row, { gap: theme.spacing.md }]}>
            <Artwork
              key={branch.id}
              shopId={shop.id}
              branchId={branch.id}
              category={shop.categories[0]}
              size={wide ? 104 : 80}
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
            <View
              role="group"
              accessibilityLabel={tr("Vælg afdeling", "Choose a branch")}
              style={[s.row, { flexWrap: "wrap" }]}
            >
              {shop.branches.map((b) => {
                const area = areaName(b.area, lang);
                const name = shop.branches.filter((x) => x.area === b.area).length > 1 ? b.address : area;
                return (
                  <Control
                    key={b.id}
                    label={name}
                    style={{ flexGrow: wide ? 0 : 1, flexShrink: 1, paddingHorizontal: theme.spacing.md }}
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
          )}
          <View
            style={{
              flexDirection: wide ? "row" : "column",
              gap: wide ? theme.spacing.xxl : theme.spacing.md,
            }}
          >
            <View style={[wide && s.fill, local.stack]}>
              <ToolSurface tone="accent" style={{ gap: theme.spacing.xs }}>
                <Text accessibilityLiveRegion="polite" style={local.offer}>
                  {branch.offer}
                </Text>
                <ToolSectionLabel>{tr("Sådan får du rabatten", "How to claim it")}</ToolSectionLabel>
                <Text selectable accessibilityLiveRegion="polite" style={s.body}>
                  {branch.instructions}
                </Text>
                {!!branch.endsOn && (
                  <Text style={s.small}>
                    {tr("Til og med ", "Through ")}
                    {date(branch.endsOn)}
                  </Text>
                )}
              </ToolSurface>
              {demo ? <DemoOfferFeedback branchId={branch.id} lang={lang} /> : renderLiveFeedback?.(branch)}
              <View style={{ gap: theme.spacing.xxs }}>
                {field(tr("Hvad får jeg?", "What do I get?"), branch.scope)}
                {!!branch.restrictions && (
                  <Text selectable style={s.small}>
                    {branch.restrictions}
                  </Text>
                )}
              </View>
            </View>
            <View style={[wide && s.fill, local.stack]}>
              <View style={{ gap: theme.spacing.xxs }}>
                <View style={[s.row, { gap: theme.spacing.xxs }]}>
                  <HomeIcon name="pin" size={16} color={c.headingAccent} />
                  <ToolSectionLabel>
                    {demo ? tr("Fiktiv adresse", "Fictional address") : tr("Adresse", "Address")}
                  </ToolSectionLabel>
                </View>
                <Text selectable style={s.body}>
                  {branch.address}
                </Text>
                {!!branch.hours && (
                  <Text selectable style={s.small}>
                    {tr("Åbningstider", "Opening hours")} · {branch.hours}
                  </Text>
                )}
              </View>
              <ToolActionButton label={mapLabel} onPress={() => showMaps(!maps)} />
              {maps && (
                <View
                  style={[
                    s.panel,
                    { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-around" },
                  ]}
                >
                  <Text style={[s.small, { width: "100%", textAlign: "center" }]}>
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
          <CollapsibleCard title={tr("Vilkår og gyldighed", "Terms and validity")} subtitle={branch.purchase}>
            <View style={local.stack}>
              {field(tr("Købsform", "Purchase type"), branch.purchase)}
              {field(tr("Gyldighed", "Validity"), validity)}
              {branch.confirmedOn && (
                <Text style={s.small}>
                  {tr("Senest bekræftet ", "Last confirmed ")}
                  {date(branch.confirmedOn)}
                  {demo && " · DEMO"}
                </Text>
              )}
            </View>
          </CollapsibleCard>
          {footer ?? (
            <View style={local.contacts}>
              <Contact lang={lang} place={shop.name + " · " + branch.address} />
              <Contact lang={lang} />
            </View>
          )}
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
  detail: { width: "100%", maxWidth: 980, alignSelf: "center", paddingVertical: theme.spacing.md },
  offer: {
    color: c.text,
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: -0.5,
    fontWeight: "800",
  },
  stack: { gap: theme.spacing.md },
  contacts: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    flexWrap: "wrap",
    columnGap: theme.spacing.sm,
  },
});
