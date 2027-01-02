import { useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Linking, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { HomeIcon } from "../../ui/HomeNavigation";
import { Screen } from "../../ui/Ui";
import { ToolSectionLabel, ToolSurface } from "../../ui/ToolSurface";
import { CollapsibleCard } from "../../ui/CollapsibleCard";
import { theme } from "../../ui/theme";
import { useCatalogue } from "./catalogue";
import { areaName, categoryName, distinctDetailTerms, isUpcoming, mapLinks, mapPreferenceKey, mapProviders, parseMapProvider, merchantLinks, type MapProvider, type Language } from "./directory";
import { Artwork, Contact, Control, c, styles as s } from "./PerkControls";

export default function PerkDetail({
  branchId,
  onSelectBranch,
  lang,
}: {
  branchId: string;
  onSelectBranch: (id: string) => void;
  lang: Language;
}) {
  const { shops: catalogue, today } = useCatalogue();
  const [maps, showMaps] = useState(false);
  const [preferredMap, setPreferredMap] = useState<MapProvider>();
  const selectedMap = useRef(false);
  useEffect(() => {
    let mounted = true;
    void AsyncStorage.getItem(mapPreferenceKey).then((value) => {
      if (mounted && !selectedMap.current) setPreferredMap(parseMapProvider(value));
    }).catch(() => undefined);
    return () => { mounted = false; };
  }, []);
  const [failed, setFailed] = useState(false);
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
  const upcoming = isUpcoming(branch, today);
  const distinct = distinctDetailTerms(branch);
  // The prominent upcoming notice and offer card already display those dates.
  const validity = !upcoming && branch.startsOn ? tr("Fra ", "From ") + date(branch.startsOn) : undefined;
  const hasTerms = !!(distinct.purchase || validity || branch.confirmedOn);
  const links = merchantLinks(shop, branch);
  const open = (url: string, onFailure?: () => void) => {
    setFailed(false);
    void Linking.openURL(url).catch(() => { setFailed(true); onFailure?.(); });
  };
  const selectMap = (provider: MapProvider) => {
    selectedMap.current = true;
    setPreferredMap(provider);
    showMaps(false);
    // Store only the user-selected provider, never the address or location.
    void AsyncStorage.setItem(mapPreferenceKey, provider).catch(() => undefined);
    open(mapLinks(branch)[provider], () => showMaps(true));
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
          <View style={[s.row, { gap: theme.spacing.md }]}>
            <Artwork
              key={branch.id}
              shopId={shop.id}
              shopName={shop.name}
              branchId={branch.id}
              category={shop.categories[0]}
              size={wide ? 104 : 80}
              lang={lang}
              detail
            />
            <View style={[s.fill, { gap: 5 }]}>
              <Text accessibilityRole="header" aria-level={1} style={s.title}>
                {shop.name}
              </Text>
              <Text style={s.small}>{shop.categories.map((cat) => categoryName(cat, lang)).join(" · ")}</Text>
              <View style={local.addressRow}>
                <Control plain testID="perk-address" label={tr("Åbn adresse i kort: ", "Open address in maps: ") + branch.address}
                  style={local.address} onPress={() => preferredMap ? open(mapLinks(branch)[preferredMap], () => showMaps(true)) : showMaps(!maps)}>
                  <HomeIcon name="pin" size={16} color={c.headingAccent} />
                  <Text style={[s.link, { flexShrink: 1 }]}>{branch.address} ↗</Text>
                </Control>
              </View>
            </View>
          </View>
          {(maps || preferredMap) && (
            <View style={local.mapOptions}>
              {!maps && preferredMap && <Control plain testID="perk-map-change" label={tr("Skift korttjeneste", "Change map service")} onPress={() => showMaps(true)}>
                <Text style={s.small}>{tr("Skift korttjeneste", "Change map service")}</Text>
              </Control>}
              {maps && <View testID="perk-map-chooser" role="group" accessibilityLabel={tr("Vælg korttjeneste", "Choose a map service")} style={[s.panel, local.mapOptions]}>
                {mapProviders.map((name) => (
                  <Control plain label={name} key={name} selected={preferredMap === name} onPress={() => selectMap(name)}>
                    <Text style={s.link}>{name} ↗</Text>
                  </Control>
                ))}
                <Control plain label={tr("Luk", "Close")} onPress={() => showMaps(false)}><Text style={s.small}>{tr("Luk", "Close")}</Text></Control>
              </View>}
            </View>
          )}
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
              <ToolSurface tone={upcoming || branch.status === "crew-experienced" || branch.status === "crew-reported" ? "warning" : "accent"} style={{ gap: theme.spacing.xs }}>
                {upcoming && (
                  <Text style={[s.body, { color: c.warn, fontWeight: "700" }]} accessibilityLiveRegion="polite">
                    {tr("Kommende · Fra ", "Upcoming · From ")}
                    {date(branch.startsOn!)}
                    {"\n"}{tr("Tilbuddet gælder ikke endnu.", "This offer is not active yet.")}
                  </Text>
                )}
                <Text testID="perk-discount" accessibilityLiveRegion="polite" style={local.offer}>
                  {branch.offer}
                </Text>
                {!!branch.restrictions && <Text style={s.body}>{branch.restrictions}</Text>}
                <ToolSectionLabel>{branch.status === "crew-experienced"
                  ? tr("Erfaring fra mandskabet", "Crew experience")
                  : branch.status === "crew-reported" ? tr("Oplysning fra mandskabet", "Crew report")
                  : upcoming ? tr("Sådan får du rabatten fra startdatoen", "How to claim it from the start date")
                  : tr("Sådan får du rabatten", "How to claim it")}</ToolSectionLabel>
                <Text testID="perk-conditions" selectable accessibilityLiveRegion="polite" style={s.body}>
                  {branch.instructions}
                </Text>
                {!!branch.endsOn && (
                  <Text style={s.small}>
                    {tr("Til og med ", "Through ")}
                    {date(branch.endsOn)}
                  </Text>
                )}
              </ToolSurface>
              {distinct.scope && <Text selectable style={s.body}>{distinct.scope}</Text>}
            </View>
            {(links.website || links.phone || branch.hours || failed) && <View style={[wide && s.fill, local.stack]}>
              {!!branch.hours && (
                <Text selectable style={s.small}>
                  {tr("Åbningstider", "Opening hours")} · {branch.hours}
                </Text>
              )}
              {(links.website || links.phone) && <View testID="perk-merchant-links" style={local.merchantLinks}>
                {links.website && <Control plain testID="perk-website" label={tr("Hjemmeside", "Website")} onPress={() => open(links.website!)}>
                  <Text style={s.link}>{tr("Hjemmeside", "Website")} ↗</Text>
                </Control>}
                {links.phone && <Control plain testID="perk-phone" label={tr("Ring til stedet: ", "Call business: ") + branch.phone} onPress={() => open(links.phone!)}>
                  <Text style={s.link}>{tr("Ring til stedet", "Call business")} ↗</Text>
                </Control>}
              </View>}
              {failed && <Text selectable accessibilityLiveRegion="polite" style={s.small}>
                {tr("Linket kunne ikke åbnes. Se adressen ovenfor, eller prøv igen.", "Could not open link. See the address above or try again.")}
              </Text>}
            </View>}
          </View>
          {hasTerms && <CollapsibleCard title={tr("Vilkår og gyldighed", "Terms and validity")}>
            <View style={local.stack}>
              {field(tr("Købsform", "Purchase type"), distinct.purchase)}
              {field(tr("Gyldighed", "Validity"), validity)}
              {branch.confirmedOn && (
                <Text style={s.small}>
                  {tr("Senest bekræftet ", "Last confirmed ")}
                  {date(branch.confirmedOn)}
                </Text>
              )}
            </View>
          </CollapsibleCard>}
          <View style={local.contacts}>
            <Contact lang={lang} place={shop.name + " · " + branch.address} />
            <Contact lang={lang} />
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

const local = StyleSheet.create({
  detail: { width: "100%", maxWidth: 980, alignSelf: "center", paddingVertical: theme.spacing.md },
  offer: {
    color: c.headingAccent,
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: -0.5,
    fontWeight: "800",
  },
  stack: { gap: theme.spacing.sm },
  addressRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap" },
  address: { justifyContent: "flex-start", alignSelf: "flex-start", maxWidth: "100%", paddingVertical: 0 },
  mapOptions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: theme.spacing.xs },
  merchantLinks: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: theme.spacing.md },
  contacts: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    flexWrap: "wrap",
    columnGap: theme.spacing.sm,
  },
});
