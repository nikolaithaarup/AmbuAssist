import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { Pressable, Text, View } from "react-native";

const mockPush = jest.fn();
const mockSetParams = jest.fn();
const mockSetLanguage = jest.fn();
let mockWidth = 390;

const ReactNative = require("react-native");
const originalPlatform = ReactNative.Platform.OS;
jest
  .spyOn(ReactNative, "useWindowDimensions")
  .mockImplementation(() => ({ width: mockWidth, height: 844 }));

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, setParams: mockSetParams }),
  useLocalSearchParams: () => ({}),
}));

jest.mock("../../auth/AuthProvider", () => ({ useAuth: () => ({ state: { status: "authorized", session: { assurance: "portal-session" } }, logout: jest.fn(), refresh: jest.fn() }) }));

jest.mock("../../state/settings", () => ({
  useSettings: () => ({
    settings: { language: "da" },
    setLanguage: mockSetLanguage,
  }),
}));

jest.mock("../../state/favourites", () => ({
  useFavourites: () => ({
    favourites: [],
    isFavourite: () => false,
    toggleFavourite: jest.fn(),
    moveFavourite: jest.fn(),
  }),
}));

jest.mock("../../i18n/useT", () => ({
  useT: () => ({ t: (key) => key }),
}));

jest.mock("../../ui/haptics", () => ({
  hapticFavourite: jest.fn(),
  hapticToolOpen: jest.fn(),
}));

jest.mock("../../ui/Background", () => {
  const { View: MockView } = require("react-native");
  return {
    Background: ({ children }) => <MockView>{children}</MockView>,
  };
});

jest.mock("../../ui/Ui", () => {
  const { Text: MockText, View: MockView } = require("react-native");
  return {
    Screen: ({ children, ...props }) => (
      <MockView testID="home-screen" {...props}>{children}</MockView>
    ),
    Subtle: ({ children }) => <MockText>{children}</MockText>,
    Title: ({ children }) => <MockText>{children}</MockText>,
  };
});

jest.mock("../../ui/NavigationCard", () => {
  const { View: MockView } = require("react-native");
  return {
    NavigationCard: (props) => (
      <MockView testID="navigation-card" {...props} />
    ),
  };
});

const Home = require("../../../app/home").default;
const AssessmentTools = require("../../../app/tools/assessment-tools").default;

describe("Home responsive mobile layout", () => {
  let renderer;

  beforeEach(() => {
    mockWidth = 390;
    jest.clearAllMocks();
  });

  afterEach(() => {
    act(() => renderer?.unmount());
    ReactNative.Platform.OS = originalPlatform;
  });

  function renderHome() {
    act(() => {
      renderer = TestRenderer.create(<Home />);
    });
    return renderer.root;
  }

  test.each([390, 1024])("Mandskabsfordele uses the shared percent icon at %i px", (width) => {
    mockWidth = width;
    ReactNative.Platform.OS = "web";
    const root = renderHome();
    const card = root.findAllByProps({ testID: "navigation-card" })
      .filter(node => node.type === View && node.props.title === "tool_crewPerks_title" && typeof node.props.onPress === "function");
    expect(card).toHaveLength(1);
    expect(card[0].props.leadingIcon.props.name).toBe("percent");
    const { iconForTool } = require("../../ui/HomeNavigation");
    expect(iconForTool("/tools/crew-perks")).toBe("percent");
    expect(iconForTool("/tools/crew-perk")).toBe("percent");
    expect(iconForTool("/tools/destination")).toBe("pin");
    act(() => card[0].props.onPress());
    expect(mockPush).toHaveBeenLastCalledWith("/tools/crew-perks");
  });

  test("keeps the mobile header compact and tools free of descriptions", () => {
    const root = renderHome();

    expect(root.findByProps({ testID: "home-screen" }).props.edges).toEqual([
      "top",
      "left",
      "right",
    ]);
    expect(root.findByProps({ testID: "home-screen" }).props.style.paddingBottom).toBe(0);
    expect(
      root.findAllByProps({ testID: "navigation-card" }).every(
        (card) => card.props.description === undefined,
      ),
    ).toBe(true);
    expect(root.findAllByType(Text).some((node) => node.props.children === "homeTagline")).toBe(false);
  });

  test("keeps desktop tool rows compact and uses the built-in language selector", () => {
    mockWidth = 1024;
    const root = renderHome();

    expect(
      root.findAllByProps({ testID: "navigation-card" }).some(
        (card) => card.props.description === undefined && card.props.compact === true,
      ),
    ).toBe(true);
    const danish = root.findAll((node) =>
      node.props.accessibilityLabel === "Dansk" &&
      typeof node.props.onPress === "function" &&
      node.props.accessibilityState?.selected === true,
    )[0];
    expect(danish).toBeDefined();
    act(() => danish?.props.onPress());
    expect(mockSetLanguage).toHaveBeenCalledWith("da");
  });

  test("keeps one VGAS entry on PWA Home and none under Assessment Tools", () => {
    ReactNative.Platform.OS = "web";
    const root = renderHome();
    const card = (view, title) => view.findAllByProps({ testID: "navigation-card" })
      .filter(node => node.type === View && node.props.title === title && typeof node.props.onPress === "function");
    const vgas = card(root, "tool_bloodgas_title");
    expect(vgas).toHaveLength(1);
    act(() => vgas[0].props.onPress());
    expect(mockPush).toHaveBeenLastCalledWith("/tools/assessment-tools/bloodgas");
    act(() => card(root, "tool_assessment_title")[0].props.onPress());
    expect(mockPush).toHaveBeenLastCalledWith("/tools/assessment-tools");
    act(() => renderer.update(<AssessmentTools />));
    const menuRow = title => renderer.root.findAllByType(Text)
      .filter(node => node.props.children === title);
    expect(menuRow("tool_bloodgas_title")).toHaveLength(0);
    expect(menuRow("tool_news2_title")).toHaveLength(1);
    expect(menuRow("tool_radio_reference_title")).toHaveLength(1);
    expect(menuRow("tool_legal_reference_title")).toHaveLength(1);
    const buttons = renderer.root.findAll(node => node.props.accessibilityRole === "button" && typeof node.props.onPress === "function");
    expect(new Set(buttons.map(node => node.props.accessibilityLabel)).size).toBe(9);
  });

  test("leaves the native Assessment Tools shortcut unchanged", () => {
    ReactNative.Platform.OS = "ios";
    act(() => { renderer = TestRenderer.create(<AssessmentTools />); });
    expect(renderer.root.findAllByType(Text).filter(node => node.props.children === "tool_bloodgas_title")).toHaveLength(1);
    const menuRows = renderer.root.findAll(node => node.props.accessibilityRole === "button" && typeof node.props.onPress === "function");
    const vgas = menuRows.find(node => node.props.accessibilityLabel === "tool_bloodgas_title");
    expect(vgas).toBeDefined();
    expect(new Set(menuRows.map(node => node.props.accessibilityLabel)).size).toBe(10);
    act(() => vgas.props.onPress());
    expect(mockPush).toHaveBeenLastCalledWith("/tools/assessment-tools/bloodgas");
  });

  test("matches FlashMedic: small accent section labels and compact header controls", () => {
    ReactNative.Platform.OS = "web";
    const root = renderHome();
    const headings = root.findAllByProps({ testID: "home-section-header" });
    expect(headings.filter((node) => node.type === View)).toHaveLength(1);
    expect(root.findAllByType(Text).some(node => node.props.children === "App & support")).toBe(false);
    const toolsHeading = root.findAllByType(Text).find((node) => node.props.children === "Værktøjer");
    expect(toolsHeading).toBeDefined();
    expect(toolsHeading.props.style.color).toBe(require("../../ui/theme").theme.colors.headingAccent);
    expect(toolsHeading.props.style.textTransform).toBe("uppercase");
    expect(root.findByProps({ testID: "home-language-controls" }).props.style.position).toBe("absolute");
    const mark = root.findByProps({ testID: "home-brand-icon" });
    expect(mark.props.style.height).toBe(56);
    const wordmark = root.findByProps({ testID: "home-brand-wordmark" });
    expect(wordmark.props.style.height).toBe(38);
  });

  test("centres PWA menu at a shared width measured from its longest title", () => {
    ReactNative.Platform.OS = "web";
    const root = renderHome();
    const menu = root.findByProps({ testID: "ambu-home-menu" });
    const probes = root.findByProps({ testID: "ambu-home-label-measure" }).findAllByType(Text);

    expect(menu.props.style.width).toBe(316);
    act(() => {
      probes.forEach((probe) =>
        probe.props.onLayout({ nativeEvent: { layout: { width: 150 } } }),
      );
    });
    expect(root.findByProps({ testID: "ambu-home-menu" }).props.style.width).toBe(298);

    act(() => {
      probes[0].props.onLayout({ nativeEvent: { layout: { width: 194 } } });
    });
    expect(root.findByProps({ testID: "ambu-home-menu" }).props.style.width).toBe(330);
    expect(root.findByProps({ testID: "ambu-home-menu" }).props.style.alignSelf).toBe("center");
  });

  test("keeps the tab bar rounded and responsive to actual safe-area width", () => {
    const root = renderHome();
    const bar = root.findByProps({testID:"ambu-bottom-navigation"});
    expect(bar.props.style.borderRadius).toBe(17);
    expect(bar.props.style.padding).toBe(1);
    expect(bar.props.style.width).toBe("100%");
    expect(bar.props.style.maxWidth).toBe(560);
    for (const width of [260, 320, 390, 430, 560]) {
      act(()=>bar.props.onLayout({nativeEvent:{layout:{width}}}));
      const settings = root.findAllByType(Text).find(node=>node.props.children==="Indstillinger" && node.props.numberOfLines===2);
      expect(settings.props.style.fontSize).toBe(width<340?10:11);
    }
  });

  test("opens real home, favourites, settings and contact tabs", () => {
    const root = renderHome();
    const tab = (label) => root.findAll(node => node.props.accessibilityRole === "tab" && node.props.accessibilityLabel === label && typeof node.props.onPress === "function")[0];
    expect(tab("Hjem").props.accessibilityState.selected).toBe(true);
    act(() => tab("Favoritter").props.onPress());
    expect(tab("Favoritter").props.accessibilityState.selected).toBe(true);
    expect(root.findAllByProps({testID:"navigation-card"})).toHaveLength(0);
    act(() => tab("Indstillinger").props.onPress());
    expect(tab("Indstillinger").props.accessibilityState.selected).toBe(true);
    expect(root.findAllByProps({testID:"navigation-card"})).toHaveLength(0);
    act(() => tab("Kontakt").props.onPress());
    expect(mockPush).toHaveBeenCalledWith("/tools/contact");
    act(() => tab("Hjem").props.onPress());
    expect(tab("Hjem").props.accessibilityState.selected).toBe(true);
    expect(root.findAllByProps({testID:"navigation-card"}).length).toBeGreaterThan(0);
  });

  test("uses the balanced branded hero and title-only cards in the web PWA", () => {
    ReactNative.Platform.OS = "web";
    const root = renderHome();

    const hero = root.findByProps({ testID: "home-hero" });
    expect(hero.props.style.borderWidth).toBeUndefined();
    expect(hero.props.style.backgroundColor).toBeUndefined();
    expect(root.findAllByProps({ testID: "navigation-card" }).every(card => card.props.compact === true)).toBe(true);
    const scroll = root.findByProps({ testID: "home-scroll" });
    expect(scroll.props.contentContainerStyle.paddingBottom).toBe(12);
    expect(scroll.findAllByProps({ testID: "home-hero" }).length).toBeGreaterThan(0);
    expect(
      root.findAllByType(Text).some(
        (node) => node.props.children === "homeTagline",
      ),
    ).toBe(true);
    expect(
      root.findAllByProps({ testID: "navigation-card" }).every(
        (card) => card.props.description === undefined,
      ),
    ).toBe(true);
  });
});
