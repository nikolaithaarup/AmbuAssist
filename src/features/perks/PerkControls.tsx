import { useState, type ReactNode, type Ref } from "react";
import { Image, Linking, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { HomeIcon } from "../../ui/HomeNavigation";
import { theme } from "../../ui/theme";
import { SUPPORT_EMAIL } from "../support/email";
import type { Category, Language } from "./directory";
import { photosFor } from "./photos";
import { goldenArches, merchantIdentity } from "./merchantIdentity";

const illustrations = {
  coffee: require("../../../assets/perks/coffee.webp"),
  burger: require("../../../assets/perks/burger.webp"),
  cafe: require("../../../assets/perks/cafe.webp"),
  pizza: require("../../../assets/perks/pizza.webp"),
  kebab: require("../../../assets/perks/kebab.webp"),
  other: require("../../../assets/perks/other.webp"),
};
export const c = theme.colors;
export const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  fill: { flex: 1, minWidth: 0 },
  title: { color: c.text, fontSize: 23, lineHeight: 28, fontWeight: "800", letterSpacing: -0.5 },
  name: { color: c.text, fontSize: 17, lineHeight: 21, fontWeight: "700", letterSpacing: -0.2 },
  label: { color: c.text, fontSize: 14, lineHeight: 19, fontWeight: "700" },
  small: { color: c.mutedText, fontSize: 13, lineHeight: 18 },
  body: { color: c.text, fontSize: 15, lineHeight: 21 },
  link: { color: c.accentMuted, fontSize: 14, lineHeight: 19, fontWeight: "700" },
  mark: {
    backgroundColor: c.headingAccent,
    color: c.onAccent,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "900",
    letterSpacing: 0.6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  control: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: c.cardBorder,
    borderRadius: theme.radii.control,
    backgroundColor: "transparent",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 6,
  },
  plain: { borderColor: "transparent", backgroundColor: "transparent", paddingHorizontal: 2 },
  active: { backgroundColor: c.accentSurface, borderColor: c.accentMuted },
  panel: {
    gap: theme.spacing.xxs,
    paddingVertical: theme.spacing.xxs,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: c.divider,
  },
});

export function Control({
  label,
  children,
  onPress,
  selected,
  expanded,
  plain,
  style,
  testID,
  controlRef,
  disabled = false,
}: {
  label: string;
  children: ReactNode;
  onPress: () => void;
  selected?: boolean;
  expanded?: boolean;
  plain?: boolean;
  style?: ViewStyle;
  testID?: string;
  controlRef?: Ref<View>;
  disabled?: boolean;
}) {
  const [focused, focus] = useState(false);
  const [hovered, hover] = useState(false);
  return (
    <Pressable
      ref={controlRef}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      disabled={disabled}
      aria-disabled={disabled || undefined}
      accessibilityState={Platform.OS === "web" ? undefined : { selected, expanded, disabled }}
      aria-pressed={selected}
      aria-expanded={expanded}
      onFocus={() => focus(true)}
      onBlur={() => focus(false)}
      onHoverIn={() => hover(true)}
      onHoverOut={() => hover(false)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.control,
        plain && styles.plain,
        style,
        (selected || expanded) && styles.active,
        (hovered || pressed) && { backgroundColor: c.pressed },
        focused && { borderColor: c.headingAccent },
        pressed && { opacity: 0.8 },
        disabled && { opacity: 0.65 },
      ]}
    >
      {children}
    </Pressable>
  );
}

export function Artwork({
  shopId,
  shopName,
  branchId,
  category,
  size,
  lang,
  detail,
}: {
  shopId: string;
  shopName?: string;
  branchId: string;
  category: Category;
  size: number;
  lang: Language;
  detail?: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const [wordmarkFailed, setWordmarkFailed] = useState(false);
  const photos = photosFor(shopId, branchId);
  const photo = photos[attempt];
  const source = photo?.asset ?? illustrations[category];
  const identity = !photo ? merchantIdentity(shopId, shopName) : undefined;
  const wordmark = !wordmarkFailed ? identity?.wordmark : undefined;
  const failed = !identity && attempt > photos.length;
  const caption = photo ? (lang === "da" ? "Foto" : "Photo") : "Illustration";
  const badge = detail || failed || identity ? null : caption;
  const next = () => setAttempt(attempt + 1);

  return (
    <View style={{ width: size, alignItems: "center", gap: 3 }}>
      <View
        style={{
          width: size,
          height: size,
          backgroundColor: c.backgroundBase,
          borderRadius: theme.radii.control,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {identity ? (
          <View testID="perk-identity" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
            style={{ width: size, height: size, alignItems: "center", justifyContent: "center", backgroundColor: wordmark ? "#f5f4ed" : identity.background }}>
            {wordmark ? (
              Platform.OS === "web" && typeof wordmark !== "number" ? (
                <img data-testid="perk-wordmark" src={typeof wordmark === "string" ? wordmark : wordmark.uri} alt=""
                  loading="eager" decoding="async" width={size - 10} height={size - 10}
                  style={{ objectFit: "contain" }} onError={() => setWordmarkFailed(true)} />
              ) : (
                <Image testID="perk-wordmark" source={typeof wordmark === "string" ? { uri: wordmark } : wordmark}
                  resizeMode="contain" accessible={false} style={{ width: size - 10, height: size - 10 }} onError={() => setWordmarkFailed(true)} />
              )
            ) : identity.arches && Platform.OS === "web" ? (
              <svg data-testid="perk-arches" aria-hidden="true" viewBox={goldenArches.viewBox} width={size * 0.62} height={size * 0.62}>
                <path fill={goldenArches.fill} d={goldenArches.path} />
              </svg>
            ) : (
              <Text testID="perk-name-tile" accessibilityElementsHidden style={{ color: identity.foreground, fontWeight: "800", fontSize: identity.label.length > 4 ? size * 0.16 : size * 0.25, letterSpacing: 0.5 }}>{identity.label}</Text>
            )}
          </View>
        ) : failed ? (
          <HomeIcon name="tag" size={28} />
        ) : Platform.OS === "web" && typeof source !== "number" ? (
          <img
            key={attempt}
            src={typeof source === "string" ? source : source.uri}
            alt=""
            loading="lazy"
            decoding="async"
            width={size}
            height={size}
            style={{ objectFit: "cover" }}
            onError={next}
          />
        ) : (
          <Image
            key={attempt}
            source={typeof source === "string" ? { uri: source } : source}
            accessible={false}
            onError={next}
            style={{ width: size, height: size }}
          />
        )}
        {badge && (
          <Text
            style={[
              styles.mark,
              {
                position: "absolute",
                bottom: 3,
                left: 3,
                fontSize: 10,
                lineHeight: 13,
                backgroundColor: c.backgroundBase,
                color: c.text,
              },
              { right: 3, paddingHorizontal: 2, letterSpacing: 0, textAlign: "center" },
            ]}
          >
            {badge}
          </Text>
        )}
      </View>
      {detail && !failed && !identity && (
        <Text style={[styles.small, { fontSize: 11, textAlign: "center" }]}>
          {photo ? [caption, photo.credit, photo.licence].join(" · ") : caption}
        </Text>
      )}
    </View>
  );
}

export function Contact({ lang, place }: { lang: Language; place?: string }) {
  const [failed, fail] = useState(false);
  const da = lang === "da";
  const label = place
    ? da
      ? "Meld forældet tilbud"
      : "Report outdated offer"
    : da
      ? "Foreslå et sted"
      : "Suggest a place";
  const subject = "AmbuAssist · " + label + (place ? " · " + place : "");
  const body = da
    ? "Undlad personoplysninger, medarbejder-ID og patientdata.\n\n"
    : "Leave out personal information, employee IDs and patient data.\n\n";
  return (
    <View>
      <Control
        plain
        label={label}
        onPress={() => {
          void Linking.openURL(
            "mailto:" +
              SUPPORT_EMAIL +
              "?subject=" +
              encodeURIComponent(subject) +
              "&body=" +
              encodeURIComponent(body),
          ).catch(() => fail(true));
        }}
      >
        <HomeIcon name="contact" size={17} />
        <Text style={[styles.link, { flexShrink: 1 }]}>{label}</Text>
      </Control>
      {failed && (
        <Text selectable accessibilityLiveRegion="polite" style={styles.small}>
          {SUPPORT_EMAIL}
        </Text>
      )}
    </View>
  );
}
