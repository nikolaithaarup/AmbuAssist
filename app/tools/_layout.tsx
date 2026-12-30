import { Stack, usePathname, useRouter } from "expo-router";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef } from "react";
import { Animated, Platform, Pressable, StatusBar, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "../../src/i18n/useT";
import { FAVOURITABLE_TOOLS } from "../../src/features/tools/catalog";
import { useFavourites } from "../../src/state/favourites";
import { Background } from "../../src/ui/Background";
import { HomeBottomBar, type HomeTab } from "../../src/ui/HomeNavigation";
import { ScreenFooterContext } from "../../src/ui/Ui";
import { hapticFavourite } from "../../src/ui/haptics";
import { theme } from "../../src/ui/theme";
import { useAuth } from "../../src/auth/AuthProvider";
import { recordToolOpen, usageToolForPath } from "../../src/analytics/usage";
import { runWebRouteTransition, usePressFeedback } from "../../src/ui/motion";
import {
  EXPANDED_TOOL_RAIL_WIDTH,
  useResponsiveLayout,
} from "../../src/ui/responsive";
import {
  beginBackNavigation,
  navigateBackOrFallback,
  releaseBackNavigationOnRouteCommit,
  type BackNavigationGate,
} from "../../src/ui/navigation";

const HEADER_BAR_HEIGHT = 58;
const TITLE_KEYS: Record<string, any> = {
  "/tools/crew-perks": "tool_crewPerks_title",
  "/tools/crew-perk": "tool_crewPerks_title",
  "/tools/destination": "tool_dest_title",
  "/tools/weight-joule-dose": "tool_weightDose_title",
  "/tools/trombolysis": "tool_trombolysis_title",
  "/tools/brandsaar": "tool_burns_title",
  "/tools/support-numbers": "tool_supportNumbers_title",
  "/tools/exams": "tool_exams_title",
  "/tools/assessment-tools": "tool_assessment_title",
  "/tools/assessment-tools/radio": "tool_radio_reference_title",
  "/tools/assessment-tools/lovgivning": "tool_legal_reference_title",
  "/tools/medical-disclaimer": "tool_meddisc_title",
  "/tools/contact": "tool_contact_title",
  "/tools/about": "tool_about_title",
  "/tools/about-support": "tool_about_support_title",
  "/tools/assessment-tools/nihss": "nihss_title",
  "/tools/assessment-tools/press": "press_title",
  "/tools/assessment-tools/hints": "tool_hints_title",
  "/tools/assessment-tools/apgar": "tool_apgar_title",
  "/tools/assessment-tools/flacc": "tool_flacc_title",
  "/tools/assessment-tools/bvc": "tool_bvc_title",
  "/tools/assessment-tools/cfs": "tool_cfs_title",
  "/tools/assessment-tools/abcstamp": "abcstamp_title",
  "/tools/assessment-tools/news2": "tool_news2_title",
  "/tools/assessment-tools/wells-dvt": "tool_wells_title",
  "/tools/assessment-tools/spinal-trauma": "tool_spine_title",
  "/tools/assessment-tools/neurological": "tool_neuro_title",
  "/tools/assessment-tools/paediatric": "tool_paediatric_title",
  "/tools/assessment-tools/behavioural-geriatric":
    "tool_behaviouralGeriatric_title",
  "/tools/assessment-tools/cardiac-resus": "tool_cardiacResus_title",
  "/tools/assessment-tools/cardiac-resus/session": "tool_cardiacResus_active_title",
  "/tools/assessment-tools/cardiac-resus/summary": "tool_cardiacResus_summary_title",
  "/tools/assessment-tools/bloodgas": "tool_bloodgas_title",
  "/tools/assessment-tools/bloodgas/acid-base": "tool_bg_acidbase_title",
  "/tools/assessment-tools/bloodgas/patterns": "tool_bg_patterns_title",
  "/tools/assessment-tools/bloodgas/infection": "tool_bg_infection_title",
};

export default function ToolsLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const { t, lang } = useT();
  const { isFavourite, toggleFavourite } = useFavourites();
  const showBack = pathname !== "/tools" && pathname !== "/tools/contact";
  // Avoid an accidental exit from active resuscitation and keep its timer controls full-height.
  const showFooter = pathname !== "/tools/assessment-tools/cardiac-resus/session";
  const selectTab = (tab: HomeTab) => {
    if (tab === "contact") {
      if (pathname !== "/tools/contact") router.push("/tools/contact");
    } else {
      router.replace({ pathname: "/home", params: { tab } });
    }
  };
  const insets = useSafeAreaInsets();
  const { isCompact, isExpanded } = useResponsiveLayout();
  const showExpandedRail = Platform.OS === "web" && isExpanded;
  const statusBarH =
    Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : insets.top;
  const side=(edge:"left"|"right",extra=0)=> Platform.OS==="web"
    ? `calc(max(${insets[edge]}px, var(--ambu-safe-${edge}, env(safe-area-inset-${edge}, 0px))) + ${extra}px)` as unknown as number
    : insets[edge]+extra;
  const headerBarHeight =
    Platform.OS === "web" ? (isCompact ? 56 : 60) : HEADER_BAR_HEIGHT;
  const topOffset = statusBarH + headerBarHeight;
  const title = useMemo(() => {
    const key = TITLE_KEYS[pathname];
    if (key) return t(key);
    const slug = pathname.split("/").filter(Boolean).at(-1) ?? "";
    return slug
      .replaceAll("-", " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }, [pathname, t, lang]);
  const favourite = isFavourite(pathname);
  const canFavourite = FAVOURITABLE_TOOLS.some(
    (tool) => tool.path === pathname,
  );
  const {accessCheck}=useAuth();
  const trackedTool = useRef<string | null>(null);
  const backNavigationGate = useRef<BackNavigationGate>({
    pendingFromPath: null,
  });
  const backFeedback = usePressFeedback();
  const favouriteFeedback = usePressFeedback();

  useEffect(() => {
    releaseBackNavigationOnRouteCommit(backNavigationGate.current, pathname);
  }, [pathname]);

  const handleBack = () => {
    beginBackNavigation(
      backNavigationGate.current,
      Platform.OS,
      pathname,
      () =>
        runWebRouteTransition("back", () => {
          if (pathname === "/tools/crew-perk" && !router.canGoBack()) router.replace("/tools/crew-perks");
          else navigateBackOrFallback(router);
        }),
    );
  };

  const favouriteControl = showBack && canFavourite ? (
    <Animated.View style={favouriteFeedback.animatedStyle}>
      <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t(favourite ? "removeFavourite" : "addFavourite")} · ${title}`}
      aria-pressed={favourite}
      onPress={() => {
        hapticFavourite();
        toggleFavourite(pathname);
      }}
      onPressIn={favouriteFeedback.onPressIn}
      onPressOut={favouriteFeedback.onPressOut}
      hitSlop={8}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.65 : 1,
      })}
    >
      <Text
        style={{
          color: favourite ? theme.colors.warn : theme.colors.mutedText,
          fontSize: 25,
        }}
      >
        {favourite ? "★" : "☆"}
      </Text>
      </Pressable>
    </Animated.View>
  ) : null;

  useEffect(() => {
    const tool = usageToolForPath(pathname);
    if (accessCheck!=="verified" || !tool || trackedTool.current === tool) return;
    trackedTool.current = tool;
    void recordToolOpen(tool);
  }, [pathname,accessCheck]);

  return (
    <Background>
      <ExpoStatusBar style="light" translucent />
      {showExpandedRail ? (
        <View
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            width: EXPANDED_TOOL_RAIL_WIDTH,
            zIndex: 1000,
            paddingTop: statusBarH + 14,
            paddingBottom: insets.bottom + 14,
            paddingLeft: insets.left + 10,
            paddingRight: 10,
            borderRightWidth: 1,
            borderRightColor: theme.colors.divider,
            backgroundColor: "rgba(16,19,15,0.90)",
            gap: 12,
          }}
        >
          <Text
            style={{
              color: theme.colors.accentMuted,
              fontSize: 14,
              fontWeight: "900",
              letterSpacing: 0.2,
            }}
          >
            ∞ AmbuAssist
          </Text>
          <Text
            accessibilityRole="header"
            numberOfLines={3}
            style={{
              color: theme.colors.text,
              fontSize: title.length >= 16 ? 15 : 17,
              lineHeight: 22,
              fontWeight: "800",
            }}
          >
            {title}
          </Text>
          {showBack ? (
            <Animated.View style={backFeedback.animatedStyle}>
              <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={handleBack}
              onPressIn={backFeedback.onPressIn}
              onPressOut={backFeedback.onPressOut}
              style={({ pressed }) => ({
                minHeight: 48,
                justifyContent: "center",
                borderRadius: theme.radii.control,
                paddingHorizontal: 12,
                backgroundColor: pressed
                  ? theme.colors.pressed
                  : theme.colors.accentSurface,
                borderWidth: 1,
                borderColor: theme.colors.cardBorder,
                opacity: pressed ? 0.78 : 1,
              })}
            >
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "800",
                  color: theme.colors.accentMuted,
                }}
              >
                ‹ {t("back")}
              </Text>
              </Pressable>
            </Animated.View>
          ) : null}
          <View style={{ flex: 1 }} />
          {favouriteControl}
        </View>
      ) : (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: side("left"),
            right: side("right"),
            height: topOffset,
            zIndex: 1000,
            paddingTop: statusBarH,
            justifyContent: "center",
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.divider,
            backgroundColor: "rgba(16,19,15,0.94)",
            ...(Platform.OS === "web"
              ? ({ boxShadow: "0 6px 22px rgba(0,0,0,0.20)" } as any)
              : null),
          }}
        >
        {showBack ? (
          <Animated.View
            style={[
              {
                position: "absolute",
                left: 8,
                bottom: 4,
              },
              backFeedback.animatedStyle,
            ]}
          >
            <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={handleBack}
            onPressIn={backFeedback.onPressIn}
            onPressOut={backFeedback.onPressOut}
            hitSlop={10}
            style={({ pressed }) => ({
              minHeight: 48,
              justifyContent: "center",
              paddingHorizontal: 12,
              opacity: pressed ? 0.65 : 1,
            })}
          >
            <Text
              style={{
                fontSize: 16,
                fontWeight: "700",
                color: theme.colors.accentMuted,
              }}
            >
              ‹ {t("back")}
            </Text>
            </Pressable>
          </Animated.View>
        ) : null}

        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={{
            color: theme.colors.text,
            fontSize: isCompact ? 14 : 15,
            lineHeight: isCompact ? 17 : 19,
            fontWeight: "700",
            textAlign: "center",
            marginLeft: showBack ? 96 : 12,
            marginRight: favouriteControl ? 60 : 12,
          }}
        >
          {title}
        </Text>

        {favouriteControl ? (
          <View
            style={{
              position: "absolute",
              right: 8,
              bottom: 4,
            }}
          >
            {favouriteControl}
          </View>
        ) : null}
        </View>
      )}

      <View style={{ flex: 1, minHeight: 0 }}>
      <ScreenFooterContext.Provider value={showFooter}>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: Platform.OS === "web" ? "none" : undefined,
          contentStyle: {
            backgroundColor: "transparent",
            paddingTop: showExpandedRail ? statusBarH : topOffset,
            paddingLeft: showExpandedRail ? EXPANDED_TOOL_RAIL_WIDTH : 0,
          },
        }}
      />
      </ScreenFooterContext.Provider>
      </View>
      {showFooter && <View testID="tools-navigation-footer" style={{ flexShrink: 0, paddingLeft: showExpandedRail ? EXPANDED_TOOL_RAIL_WIDTH + 12 : side("left",4), paddingRight: side("right",4), backgroundColor: theme.colors.backgroundBase }}>
        <HomeBottomBar active={pathname === "/tools/contact" ? "contact" : "home"} isDa={lang === "da"} onSelect={selectTab}/>
      </View>}
    </Background>
  );
}
