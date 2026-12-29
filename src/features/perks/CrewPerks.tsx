import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { usePressFeedback } from "../../ui/motion";
import { HomeIcon } from "../../ui/HomeNavigation";
import { ToolActionButton, ToolSectionLabel, ToolSurface } from "../../ui/ToolSurface";
import { Input, Screen } from "../../ui/Ui";
import { theme } from "../../ui/theme";
import { useCatalogue } from "./catalogue";
import {
  areaName,
  areas,
  categories,
  categoryName,
  findPlaces,
  isUpcoming,
  type Area,
  type Category,
  type Language,
} from "./directory";
import { Artwork, Contact, Control, c, styles as s } from "./PerkControls";
import { useNearby } from "./nearby";

type ListProps = {
  lang: Language;
  onOpen: (branchId: string) => void;
};

function ShopCard({
  item,
  lang,
  onOpen,
  compact,
  today,
}: ListProps & {
  item: ReturnType<typeof findPlaces>[number];
  compact: boolean;
  today: string;
}) {
  const { shop, branch, distance } = item;
  const [focus, setFocus] = useState(false);
  const [hover, setHover] = useState(false);
  const feedback = usePressFeedback(0.985);
  const location = areaName(branch.area, lang);
  const category = categoryName(shop.categories[0], lang);
  const km =
    distance === undefined
      ? ""
      : (distance < 0.1 ? "< 0,1" : distance.toFixed(1)).replace(/[.,]/, lang === "da" ? "," : ".") + " km";
  const claim = [branch.restrictions, branch.instructions].filter(Boolean).join(" ");
  const upcoming = isUpcoming(branch, today);
  const start = branch.startsOn?.split("-").reverse().join(".");
  const startNotice = upcoming
    ? (lang === "da" ? "Kommende · Fra " : "Upcoming · From ") + start
    : "";
  // A different branch can have a different discount or proof requirement.
  const other = item.matches[1];
  const sharedOffer =
    item.matches.length === 2 &&
    !km &&
    other.area !== branch.area &&
    other.status === branch.status &&
    other.offer === branch.offer &&
    other.instructions === branch.instructions &&
    other.purchase === branch.purchase &&
    other.scope === branch.scope &&
    other.restrictions === branch.restrictions &&
    other.startsOn === branch.startsOn &&
    other.endsOn === branch.endsOn;
  const places = sharedOffer
    ? " · " + areaName(other.area, lang)
    : item.matches.length > 1
      ? " (+" + (item.matches.length - 1) + ")"
      : "";
  const label = [shop.name, category, location + places, km && "· " + km, startNotice, branch.offer, claim]
    .filter(Boolean)
    .join(" ");
  return (
    <Animated.View style={[{ flex: 1 }, feedback.animatedStyle]}>
      <Pressable
        onPress={() => onOpen(branch.id)}
        testID={shop.id}
        accessibilityLabel={Platform.OS === "web" ? undefined : label}
        accessibilityRole="button"
        onPressIn={feedback.onPressIn}
        onPressOut={feedback.onPressOut}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onHoverIn={() => setHover(true)}
        onHoverOut={() => setHover(false)}
        style={({ pressed }) => [
          local.shopRow,
          compact && { gap: theme.spacing.sm },
          (focus || hover || pressed) && {
            backgroundColor: c.pressed,
            borderBottomColor: focus ? c.headingAccent : c.accentMuted,
          },
        ]}
      >
        <Artwork
          key={branch.id}
          shopId={shop.id}
          shopName={shop.name}
          branchId={branch.id}
          category={shop.categories[0]}
          size={compact ? 70 : 84}
          lang={lang}
        />
        <View style={[s.fill, { gap: 2 }]}>
          <Text style={s.name}>{shop.name}</Text>
          <Text style={s.small}>
            {category} · {location}
            {places}
            {!!km && <Text style={local.distance}> · {km}</Text>}
          </Text>
          {!!startNotice && (
            <Text style={[s.small, { color: c.warn, fontWeight: "700" }]}>{startNotice}</Text>
          )}
          <Text style={local.offer}>{branch.offer}</Text>
          <Text style={(branch.status === "crew-experienced" || branch.status === "crew-reported") ? [s.small, { color: c.warn }] : s.small}>{claim}</Text>
        </View>
        <Text aria-hidden style={{ color: c.accentMuted, fontSize: 23 }}>
          ›
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export default function CrewPerks({ lang, onOpen }: ListProps) {
  const { shops, today } = useCatalogue();
  const points = useMemo(
    () =>
      shops.flatMap((shop) =>
        shop.branches.flatMap((b) =>
          b.point?.verified ? [{ id: b.id, ...b.point }] : [],
        ),
      ),
    [shops],
  );
  const { status, distances, locate, clear } = useNearby(points);
  const [query, setQuery] = useState("");
  const [area, setArea] = useState<Area | "all">("all");
  const [category, setCategory] = useState<Category | "all">("all");
  const [menu, setMenu] = useState<"area" | "category" | null>(null);
  const areaTrigger = useRef<View>(null);
  const categoryTrigger = useRef<View>(null);
  const closeMenu = useCallback(() => {
    setMenu(null);
    if (Platform.OS === "web" && menu) {
      const trigger = menu === "area" ? areaTrigger : categoryTrigger;
      trigger.current?.focus();
    }
  }, [menu]);

  useEffect(() => {
    if (Platform.OS !== "web" || !menu) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [menu, closeMenu]);

  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const wide = width >= 720 * Math.max(fontScale, 1);
  const compact = width < 330 * Math.max(fontScale, 1);
  const da = lang === "da";
  const tr = (danish: string, english: string) => (da ? danish : english);
  const places = findPlaces(shops, { query, area, category }, distances);
  const filtered = !!query || area !== "all" || category !== "all";
  const near = status === "ready" || status === "locating";
  const nearLabel = status === "locating" ? tr("Annuller", "Cancel") : tr("Nær mig", "Near me");
  const notice = {
    idle: "",
    locating: tr("Finder din position én gang…", "Checking your location once…"),
    ready: tr(
      "Ca. afstand i luftlinje. Beregnet på din enhed.",
      "Approximate straight-line distance. Calculated on your device.",
    ),
    denied: tr(
      "Ingen adgang til position. Vælg et område i stedet.",
      "Location permission denied. Choose an area instead.",
    ),
    inaccurate: tr(
      "Positionen er for upræcis. Vælg et område, eller prøv igen.",
      "Location is too imprecise. Choose an area or try again.",
    ),
    unavailable: tr(
      "Afstand er ikke tilgængelig. Du kan stadig vælge et område.",
      "Distance unavailable. You can still choose an area.",
    ),
  }[status];
  const reset = () => {
    setQuery("");
    setArea("all");
    setCategory("all");
    setMenu(null);
    clear();
  };
  const filter = (kind: "category" | "area", name: string, title: string, active: boolean) => (
    <Control
      controlRef={kind === "area" ? areaTrigger : categoryTrigger}
      label={name + ", " + title}
      plain
      style={{ flex: 1, minWidth: 0, paddingHorizontal: 6 }}
      expanded={menu === kind}
      selected={active}
      onPress={() => setMenu(menu === kind ? null : kind)}
    >
      {!compact && <HomeIcon name={kind === "area" ? "pin" : "grid"} size={17} />}
      <Text style={[s.label, { flexShrink: 1 }]}>{title}</Text>
      <HomeIcon name={menu === kind ? "up" : "down"} size={16} />
    </Control>
  );
  const allCategories = tr("Alle kategorier", "All categories");
  const allAreas = tr("Alle områder", "All areas");
  const choices =
    menu === "area"
      ? [["all", allAreas], ...Object.keys(areas).map((key) => [key, areaName(key as Area, lang)])]
      : [
          ["all", tr("Alle", "All")],
          ...Object.keys(categories).map((key) => [key, categoryName(key as Category, lang)]),
        ];
  const branchCount = places.reduce((sum, item) => sum + item.matches.length, 0);
  const upcomingCount = places.reduce((sum, item) =>
    sum + item.matches.filter((branch) => isUpcoming(branch, today)).length, 0);
  const columns = wide ? 2 : 1;
  const rows = [];
  for (let i = 0; i < places.length; i += columns) rows.push(places.slice(i, i + columns));
  const resetLabel = tr("Nulstil filtre", "Reset filters");

  return (
    <Screen style={{ paddingTop: 12, paddingBottom: 0 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        testID="perks-list"
        contentContainerStyle={local.list}
        showsVerticalScrollIndicator={false}
      >
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ gap: theme.spacing.xs }}>
          {!!shops.length && (
            <ToolSurface
              style={[
                { paddingHorizontal: 0, paddingVertical: 0 },
                wide ? [s.row, { gap: theme.spacing.lg }] : { gap: 2 },
              ]}
            >
              <View style={[s.row, wide && s.fill]}>
                <View style={[s.fill, { justifyContent: "center" }]}>
                  <View pointerEvents="none" style={{ position: "absolute", left: 12, zIndex: 1 }}>
                    <HomeIcon name="search" size={19} color={c.mutedText} />
                  </View>
                  <Input
                    value={query}
                    onChangeText={setQuery}
                    onFocus={() => setMenu(null)}
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    returnKeyType="search"
                    accessibilityLabel={tr(
                      "Søg efter sted, adresse eller kategori",
                      "Search places, addresses or categories",
                    )}
                    placeholder={tr("Søg sted, vej…", "Search places…")}
                    style={{
                      paddingLeft: 38,
                      paddingRight: query ? 43 : 8,
                      minHeight: 44,
                      paddingVertical: 10,
                    }}
                  />
                  {!!query && (
                    <Control
                      plain
                      label={tr("Ryd søgning", "Clear search")}
                      onPress={() => setQuery("")}
                      style={{ position: "absolute", right: 0 }}
                    >
                      <Text style={{ fontSize: 22, color: c.mutedText }}>×</Text>
                    </Control>
                  )}
                </View>
                <Control
                  plain
                  style={{ paddingHorizontal: theme.spacing.sm }}
                  label={nearLabel}
                  selected={near}
                  onPress={() => {
                    setMenu(null);
                    if (near) clear();
                    else locate();
                  }}
                >
                  <HomeIcon name="near" size={17} />
                  <Text style={s.link}>{nearLabel}</Text>
                </Control>
              </View>
              <View style={[s.row, wide && { flex: 1 }]}>
                {filter(
                  "category",
                  tr("Kategori", "Category"),
                  category === "all" ? allCategories : categoryName(category, lang),
                  category !== "all",
                )}
                {filter(
                  "area",
                  tr("Område", "Area"),
                  area === "all" ? allAreas : areaName(area, lang),
                  area !== "all",
                )}
              </View>
            </ToolSurface>
          )}
          {menu && !!shops.length && (
            <View
              role="group"
              accessibilityLabel={menu === "area" ? tr("Område", "Area") : tr("Kategori", "Category")}
              style={[s.panel, { flexDirection: "row", flexWrap: "wrap" }]}
            >
              {choices.map(([id, name]) => {
                const selected = id === (menu === "area" ? area : category);
                return (
                  <Control
                    plain
                    key={id}
                    label={name}
                    selected={selected}
                    onPress={() => {
                      if (menu === "area") setArea(id as Area | "all");
                      else setCategory(id as Category | "all");
                      closeMenu();
                    }}
                    style={{
                      flexBasis: wide ? "24%" : "48%",
                      flexGrow: 1,
                      justifyContent: "flex-start",
                      paddingHorizontal: 9,
                    }}
                  >
                    <Text style={[s.label, { flexShrink: 1 }]}>
                      {name}
                      {selected ? "  ✓" : ""}
                    </Text>
                  </Control>
                );
              })}
            </View>
          )}
          {!!shops.length && !!notice && (
            <Text accessibilityLiveRegion="polite" style={s.small}>
              {notice}
            </Text>
          )}
        </View>
        {!!shops.length && (
          <View style={[s.row, { minHeight: 34, marginTop: wide ? 10 : 2 }]}>
            <HomeIcon name="tag" size={18} color={c.headingAccent} />
            <View style={s.fill} accessibilityLiveRegion="polite">
              <ToolSectionLabel>
                {places.length} {places.length === 1 ? tr("sted", "place") : tr("steder", "places")}
                {branchCount > places.length &&
                  " · " + branchCount + tr(" afdelinger", " branches")}
                {upcomingCount > 0 && " · " + upcomingCount + tr(" kommende", " upcoming")}
                {status === "ready" && tr(" · Nærmest først", " · Nearest first")}
              </ToolSectionLabel>
            </View>
            {filtered && places.length > 0 && (
              <Control plain label={resetLabel} onPress={reset}>
                <Text style={s.link}>{resetLabel}</Text>
              </Control>
            )}
          </View>
        )}
        {!places.length && (
          <ToolSurface
            style={{ alignItems: "center", alignSelf: "center", paddingVertical: theme.spacing.lg }}
          >
            <HomeIcon name={shops.length ? "search" : "tag"} size={28} />
            <Text accessibilityLiveRegion="polite" style={[s.name, { textAlign: "center" }]}>
              {filtered && shops.length
                ? tr("Ingen steder matcher", "No matching places")
                : tr("Ingen aktive tilbud endnu", "No active offers yet")}
            </Text>
            {filtered && !!shops.length && (
              <ToolActionButton label={resetLabel} onPress={reset} tone="secondary" compact />
            )}
          </ToolSurface>
        )}
        {rows.map((row) => (
          <View key={row[0].shop.id} style={{ flexDirection: "row", gap: theme.spacing.xxl }}>
            {row.map((item) => (
              <ShopCard
                key={item.shop.id}
                item={item}
                lang={lang}
                compact={compact}
                today={today}
                onOpen={onOpen}
              />
            ))}
            {wide && row.length === 1 && <View style={s.fill} />}
          </View>
        ))}
        <Contact lang={lang} />
      </ScrollView>
    </Screen>
  );
}

const local = StyleSheet.create({
  list: { width: "100%", maxWidth: 1080, alignSelf: "center", paddingBottom: theme.spacing.lg },
  shopRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: 2,
    borderBottomWidth: 1,
    borderBottomColor: c.divider,
  },
  distance: { color: c.accentMuted, fontWeight: "700" },
  offer: { color: c.headingAccent, fontSize: 17, lineHeight: 22, fontWeight: "800", letterSpacing: -0.2 },
});
