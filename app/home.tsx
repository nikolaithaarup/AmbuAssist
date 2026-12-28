import { isDemo } from "../src/features/perks/mode";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  Animated,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { FAVOURITABLE_TOOLS, HOME_TOOLS, type ToolDefinition } from "../src/features/tools/catalog";
import { useT } from "../src/i18n/useT";
import { useFavourites } from "../src/state/favourites";
import { useSettings } from "../src/state/settings";
import { Background } from "../src/ui/Background";
import { hapticFavourite, hapticToolOpen } from "../src/ui/haptics";
import { NavigationCard } from "../src/ui/NavigationCard";
import StaticEcg from "../src/ui/StaticEcg";
import { HomeBottomBar, HomeIcon, iconForTool, type HomeTab } from "../src/ui/HomeNavigation";
import { theme } from "../src/ui/theme";
import { Screen, Subtle } from "../src/ui/Ui";
import { usePressFeedback } from "../src/ui/motion";
import { useResponsiveLayout } from "../src/ui/responsive";
import HomeAccountSettings from "../src/features/home/HomeAccountSettings";
import { orderedFavouriteTools, filterToolSearch } from "../src/features/home/toolSearch";

function LanguageButton({
  language,
  selected,
  compact,
  onPress,
}: {
  language: "en" | "da";
  selected: boolean;
  compact: boolean;
  onPress: () => void;
}) {
  const pwa = Platform.OS === "web";
  const pressFeedback = usePressFeedback(0.95);
  const [focused, setFocused] = useState(false);

  return (
    <Animated.View style={pressFeedback.animatedStyle}>
      <Pressable
        onPress={onPress}
        onPressIn={pressFeedback.onPressIn}
        onPressOut={pressFeedback.onPressOut}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => ({
          opacity: pressed ? 0.82 : 1,
          minWidth: 44,
          minHeight: 44,
          padding: compact ? 6 : 7,
          borderRadius: 12,
          borderWidth: 1,
          borderColor:
            pwa && focused
              ? theme.colors.focus
              : pwa && selected
              ? "rgba(174,190,144,0.38)"
              : theme.colors.cardBorder,
          backgroundColor: selected
            ? theme.colors.accentSurface
            : focused
              ? "rgba(174,190,144,0.14)"
            : pwa
              ? "rgba(16,19,15,0.22)"
              : "transparent",
          alignItems: "center",
          justifyContent: "center",
          alignSelf: "center",
        })}
        accessibilityRole="button"
        accessibilityLabel={language === "en" ? "English" : "Dansk"}
        accessibilityState={{ selected }}
      >
        <Image
          source={
            language === "en"
              ? require("../assets/flags/gb.png")
              : require("../assets/flags/dk.png")
          }
          style={
            compact
              ? pwa
                ? { width: 24, height: 24, borderRadius: 6 }
                : { width: 24, height: 24, borderRadius: 6 }
              : { width: 32, height: 32, borderRadius: 8 }
          }
          resizeMode="cover"
        />
      </Pressable>
    </Animated.View>
  );
}

function HomeSectionHeader({
  title,
  count,
}: {
  title: string;
  count?: number;
}) {
  return (
    <View
      testID="home-section-header"
      style={{
        minHeight: 21,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginTop: 5,
        marginBottom: 2,
      }}
    >
      <Text style={{
        color: theme.colors.headingAccent,
        fontSize: 12,
        lineHeight: 17,
        letterSpacing: 0.8,
        fontWeight: "900",
        textTransform: "uppercase",
      }}>
        {title}
      </Text>
      {typeof count === "number" ? (
        <Text style={{
          color: theme.colors.mutedText,
          fontSize: 12,
          lineHeight: 17,
          fontWeight: "700",
          fontVariant: ["tabular-nums"],
        }}>
          {count}
        </Text>
      ) : null}
    </View>
  );
}

export default function Home() {
  const { width } = useWindowDimensions();
  const compact = width < 600;
  const pwa = Platform.OS === "web";
  const { isExpanded } = useResponsiveLayout();
  const expanded = pwa && isExpanded;
  const router = useRouter();
  const { tab: requestedTab } = useLocalSearchParams<{tab?:string}>();
  const [tab,setTab] = useState<HomeTab>("home");
  useEffect(()=>{if(requestedTab==="favourites"||requestedTab==="settings"||requestedTab==="home")setTab(requestedTab);},[requestedTab]);
  const { setLanguage, settings } = useSettings();
  const { t } = useT();
  const { favourites, isFavourite, toggleFavourite, moveFavourite } = useFavourites();
  const favouriteTools = orderedFavouriteTools(favourites, FAVOURITABLE_TOOLS);
  const [query, setQuery] = useState("");
  const [reordering, setReordering] = useState(false);
  const showPerks = tab === "home" && "mandskabsfordele crew perks rabat mad kaffe food discount".includes(query.trim().toLowerCase());
  const visibleTools = query.trim() ? filterToolSearch(FAVOURITABLE_TOOLS, query, (tool) => t(tool.titleKey)) : HOME_TOOLS;
  const [labelWidths, setLabelWidths] = useState<Record<string, number>>({});
  const menuLabels = Array.from(new Set(
    [...favouriteTools, ...HOME_TOOLS].map((tool) => t(tool.titleKey)),
  ));
  // Use the measured longest title (including translated and favourite tools)
  // rather than letting every card fill the available width.
  const longestLabel = Math.max(0, ...menuLabels.map((label) => labelWidths[label] ?? 0));
  const menuGutter = compact ? 60 : 84;
  const availableMenuWidth = Math.max(0, width - menuGutter);
  const webMenuWidth = Math.max(0, Math.min(
    440,
    availableMenuWidth,
    longestLabel > 0 ? Math.max(296, Math.ceil(longestLabel + 148)) : 316,
  ));
  const measureTitle = (label: string, measured: number) => {
    if (measured <= 0) return;
    setLabelWidths((previous) =>
      Math.abs((previous[label] ?? 0) - measured) < 1
        ? previous
        : { ...previous, [label]: measured },
    );
  };

  const openTool = (tool: ToolDefinition) => {
    hapticToolOpen();
    router.push(tool.path);
  };

  const toggleTool = (tool: ToolDefinition) => {
    hapticFavourite();
    toggleFavourite(tool.path);
  };

  const renderTool = (tool: ToolDefinition, titleOnly = false) => (
    <NavigationCard
      key={`${titleOnly ? "favourite" : "tool"}-${tool.path}`}
      title={t(tool.titleKey)}
      leadingIcon={<HomeIcon name={iconForTool(tool.path)} />}
      compact
      favourite={isFavourite(tool.path)}
      onPress={() => openTool(tool)}
      onToggleFavourite={() => toggleTool(tool)}
    />
  );

  const hero = (
    <View
      testID="home-hero"
      style={{
        width: "100%",
        alignItems: "center",
        paddingTop: compact ? 18 : 22,
        paddingBottom: compact ? 6 : 10,
      }}
    >
      <View style={{ width: "100%", alignItems: "center", position: "relative" }}>
        <Image
          testID="home-brand-icon"
          source={require("../assets/synapse-icon.png")}
          style={{
            width: compact ? 112 : 136,
            height: compact ? 56 : 68,
            overflow: "hidden",
          }}
          resizeMode="cover"
        />
        <Image
          testID="home-brand-wordmark"
          source={require("../assets/ambuassist-logo.png")}
          style={{
            width: "100%",
            maxWidth: compact ? 274 : 312,
            height: compact ? 38 : 43,
            marginTop: -4,
          }}
          resizeMode="contain"
        />
        {pwa ? (
          <Subtle
            style={{
              textAlign: "center",
              marginTop: -3,
              fontSize: 13,
              lineHeight: 18,
            }}
          >
            {t("homeTagline")}
          </Subtle>
        ) : null}
        <View
          testID="home-language-controls"
          style={{
            position: "absolute",
            right: 0,
            top: 0,
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
          }}
        >
          {(["en", "da"] as const).map((language) => (
            <LanguageButton
              key={language}
              language={language}
              selected={settings.language === language}
              compact
              onPress={() => setLanguage(language)}
            />
          ))}
        </View>
      </View>
      {!pwa && !compact ? (
        <Subtle style={{ textAlign: "center", fontSize: 13, lineHeight: 18 }}>
          {t("homeTagline")}
        </Subtle>
      ) : null}
      <StaticEcg color={theme.colors.headingAccent} />
    </View>
  );

  const menu = (
    <View
      testID="ambu-home-menu"
      style={{
        width: pwa ? webMenuWidth : "100%",
        maxWidth: "100%",
        alignSelf: "center",
        gap: compact ? 6 : 8,
      }}
    >
      {pwa ? (
        <View
          testID="ambu-home-label-measure"
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: "absolute", top: 0, left: 0, opacity: 0, alignItems: "flex-start" }}
        >
          {menuLabels.map((label) => (
            <Text
              key={label}
              numberOfLines={1}
              onLayout={(event) => measureTitle(label, event.nativeEvent.layout.width)}
              style={{
                alignSelf: "flex-start",
                color: theme.colors.text,
                fontSize: 16,
                lineHeight: 21,
                fontWeight: "700",
                letterSpacing: -0.15,
              }}
            >
              {label}
            </Text>
          ))}
        </View>
      ) : null}
      {tab === "home" ? <TextInput testID="home-tool-search" accessibilityLabel={settings.language === "da" ? "Søg værktøjer" : "Search tools"} placeholder={settings.language === "da" ? "Søg værktøjer…" : "Search tools…"} placeholderTextColor={theme.colors.mutedText} value={query} onChangeText={setQuery} autoCorrect={false} style={{ minHeight: 46, borderWidth: 1, borderColor: theme.colors.cardBorder, borderRadius: 12, paddingHorizontal: 12, color: theme.colors.text, backgroundColor: theme.colors.cardElevated }} /> : null}
      {showPerks && (
        <NavigationCard
          testID="crew-perks-preview"
          compact
          leadingIcon={<HomeIcon name="tag" color={theme.colors.headingAccent} />}
          title={(settings.language === "da" ? "Mandskabsfordele" : "Crew perks") + (isDemo ? " · DEMO" : "")}
          onPress={() => router.push("/tools/crew-perks")}
        />
      )}
      {(tab === "favourites" || (tab === "home" && favouriteTools.length > 0 && !query.trim())) ? (
        <>
          <HomeSectionHeader
            title={settings.language === "da" ? "Favoritter" : "Favourites"}
            count={favouriteTools.length}
          />
          {tab === "favourites" && favouriteTools.length > 1 ? <Pressable accessibilityRole="button" onPress={() => setReordering(value => !value)} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ color: theme.colors.headingAccent, fontWeight: "700" }}>{reordering ? (settings.language === "da" ? "Færdig" : "Done") : (settings.language === "da" ? "Skift rækkefølge" : "Reorder")}</Text></Pressable> : null}
          {favouriteTools.length ? favouriteTools.map((tool, index) => tab === "favourites" && reordering ? <View key={tool.path} style={{ gap: 4 }}><Text style={{ color: theme.colors.text }}>{t(tool.titleKey)}</Text><View style={{ flexDirection: "row", gap: 12 }}>{([-1, 1] as const).map(direction => { const disabled = index + direction < 0 || index + direction >= favouriteTools.length; return <Pressable key={direction} accessibilityRole="button" accessibilityLabel={(settings.language === "da" ? (direction < 0 ? "Flyt op: " : "Flyt ned: ") : (direction < 0 ? "Move up: " : "Move down: ")) + t(tool.titleKey)} disabled={disabled} accessibilityState={{ disabled }} onPress={() => moveFavourite(tool.path, direction)} style={{ minHeight: 44, minWidth: 48, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: theme.colors.cardBorder, borderRadius: 10, opacity: disabled ? 0.35 : 1 }}><Text style={{ color: theme.colors.text }}>{direction < 0 ? "↑" : "↓"}</Text></Pressable>; })}</View></View> : renderTool(tool, true)) : <Subtle>{settings.language === "da" ? "Tryk på stjernen ved et værktøj for at gemme det." : "Tap the star next to a tool to save it."}</Subtle>}
          <View style={{ height: 6 }} />
        </>
      ) : null}

      {tab === "home" && (!showPerks || visibleTools.length > 0) && <><HomeSectionHeader
        title={settings.language === "da" ? "Værktøjer" : "Tools"}
        count={visibleTools.length}
      />
      {visibleTools.map((tool) => renderTool(tool))}{visibleTools.length === 0 ? <Subtle>{settings.language === "da" ? "Ingen værktøjer fundet" : "No tools found"}</Subtle> : null}</>}
      {tab === "settings" && <><HomeSectionHeader title={settings.language === "da" ? "Indstillinger" : "Settings"} /><Subtle>{settings.language === "da" ? "Sprog" : "Language"}</Subtle><View style={{flexDirection:"row",gap:10}}>{(["da","en"] as const).map(language=><LanguageButton key={language} language={language} selected={settings.language===language} compact onPress={()=>setLanguage(language)}/>)}</View><HomeAccountSettings /></>}


    </View>
  );

  const studioFooter = (
    <View
      testID="home-synapsestudio-footer"
      style={{ width: "100%", alignItems: "center", gap: 0, marginTop: 24 }}
    >
      <Text
        style={{
          color: theme.colors.mutedText,
          fontSize: 11,
          lineHeight: 16,
          letterSpacing: 1.1,
          fontWeight: "600",
          textAlign: "center",
        }}
      >
        Part of
      </Text>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Besøg SynapseStudio"
        hitSlop={8}
        onPress={() => { void Linking.openURL("https://synapsestudio.dk"); }}
        style={({ pressed }) => ({
          minWidth: 164,
          minHeight: 44,
          alignItems: "center",
          justifyContent: "center",
          opacity: pressed ? 0.75 : 1,
        })}
      >
        <Image
          source={require("../assets/synapsestudio-logo-white.png")}
          style={{ width: 164, height: 44 }}
          resizeMode="contain"
        />
      </Pressable>
    </View>
  );

  return (
    <Background variant="home">
      <Screen
        edges={["top", "left", "right"]}
        style={{
          paddingTop: pwa ? (compact ? 4 : 10) : compact ? 2 : 8,
          // The bottom bar owns the bottom safe area; do not add another screen gutter.
          paddingBottom: 0,
          paddingHorizontal: pwa ? (compact ? 20 : 26) : compact ? 10 : 18,
          // The footer is a flex sibling of the scroll view, with its own 1px clearance.
          gap: pwa ? 0 : compact ? 4 : 14,
        }}
      >
        {pwa ? (
          <ScrollView
            testID="home-scroll"
            style={{flex:1,minHeight:0}}
            contentContainerStyle={{
              paddingBottom: compact ? 12 : 18,
              paddingTop: compact ? 8 : 12,
              paddingHorizontal: compact ? 0 : 8,
              alignItems: expanded ? "flex-start" : "center",
            }}
          >
            <View
              style={{
                width: "100%",
                maxWidth: expanded ? 1060 : 600,
                alignSelf: "center",
                flexDirection: expanded ? "row" : "column",
                alignItems: expanded ? "flex-start" : "center",
                gap: expanded ? 24 : 0,
              }}
            >
              <View
                style={{
                  flex: expanded ? 0.78 : undefined,
                  width: expanded ? undefined : "100%",
                  minWidth: 0,
                  paddingTop: expanded ? 26 : 0,
                }}
              >
                {hero}
              </View>
              <View style={{ flex: expanded ? 1.22 : undefined, width: expanded ? undefined : "100%", minWidth: 0 }}>
                {menu}
              </View>
            </View>
            {studioFooter}
          </ScrollView>
        ) : (
          <>
            {hero}
            <ScrollView
              style={{flex:1,minHeight:0}}
              contentContainerStyle={{
                paddingBottom: 28,
                paddingTop: compact ? 2 : 8,
                paddingHorizontal: compact ? 0 : 8,
                alignItems: "center",
              }}
            >
              {menu}
              {studioFooter}
            </ScrollView>
          </>
        )}
        <HomeBottomBar active={tab} isDa={settings.language==="da"} onSelect={next=>{if(next==="contact"){router.push("/tools/contact");}else{setTab(next);router.setParams({tab:next});}}}/>
      </Screen>
    </Background>
  );
}
