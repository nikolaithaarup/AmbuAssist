import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { Animated, Text } from "react-native";
import { AboutSupportScreen } from "./AboutSupportScreen.web";

const mockUseReducedMotionPreference = jest.fn(() => false);

jest.mock("../../i18n/useT", () => {
  const { da } = jest.requireActual("../../i18n/strings");
  return { useT: () => ({ lang: "da", t: (key) => da[key] ?? key }) };
});
jest.mock("../../auth/AuthProvider", () => ({
  useAuth: () => ({
    state: { status: "authorized", session: { assurance: "portal-session" } },
    logout: jest.fn(),
  }),
}));

jest.mock("../../ui/motion", () => ({
  usePressFeedback: () => ({
    animatedStyle: {},
    onPressIn: jest.fn(),
    onPressOut: jest.fn(),
  }),
  useReducedMotionPreference: (...args) => mockUseReducedMotionPreference(...args),
}));

function textContent(root) {
  return root
    .findAllByType(Text)
    .flatMap((node) => node.props.children)
    .filter((child) => typeof child === "string")
    .join(" ");
}

describe("AboutSupportScreen web experience", () => {
  beforeAll(() => {
    jest.spyOn(Animated, "timing").mockImplementation(() => ({
      start: (callback) => callback?.({ finished: true }),
      stop: jest.fn(),
      reset: jest.fn(),
    }));
  });

  afterAll(() => jest.restoreAllMocks());

  beforeEach(() => mockUseReducedMotionPreference.mockReturnValue(false));

  test("renders the supplied contact navigation outside scrolling content", () => {
    let renderer;
    act(() => { renderer = TestRenderer.create(<AboutSupportScreen initialSection="contact" footer={<Text testID="contact-nav-probe">Navigation</Text>} />); });
    const footer = renderer.root.findAllByProps({ testID: "about-navigation-footer" });
    expect(footer.length).toBeGreaterThan(0);
    expect(footer[0].findAllByProps({ testID: "contact-nav-probe" }).length).toBeGreaterThan(0);
    act(() => renderer.unmount());
  });

  test("keeps product identity and critical safety information visible", () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(<AboutSupportScreen />);
    });

    const copy = textContent(renderer.root);
    expect(renderer.root.findAllByProps({ testID: "about-product-identity" }).length).toBeGreaterThan(0);
    expect(copy).toContain("Kontakt & support");
    expect(copy).toContain("Akut behandling må aldrig forsinkes");
    expect(copy).toContain("Nikolai Louis Kleftås Thaarup");
    expect(copy).not.toContain("Tilsigtet brug");
    expect(copy).toContain("nikolai_91@live.com");
    expect(copy).toContain("Medtag aldrig patientoplysninger");
    expect(copy).not.toContain("Grundlæggende brug af appen og værktøjerne kan registreres");
  });

  test("presents the optional guide with both platform instructions", () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(<AboutSupportScreen />);
    });

    expect(renderer.root.findAllByProps({ testID: "about-install-guide" })).toHaveLength(0);
    const toggle = renderer.root.findByProps({ testID: "about-install-toggle" });
    act(() => toggle.props.onPress());
    expect(renderer.root.findAllByProps({ testID: "about-install-steps-ios" }).length).toBeGreaterThan(0);
    expect(textContent(renderer.root)).toContain("Føj til hjemmeskærm");

    const android = renderer.root.findByProps({ accessibilityLabel: "Android" });
    act(() => android.props.onPress());
    expect(renderer.root.findAllByProps({ testID: "about-install-steps-android" }).length).toBeGreaterThan(0);
    expect(textContent(renderer.root)).toContain("Installer app eller Føj til startskærm");
  });

  test("uses compact disclosures and preserves legacy deep-link targets", () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(<AboutSupportScreen initialSection="limitations" />);
    });

    expect(renderer.root.findAllByProps({ testID: "about-support-section-about" }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ testID: "about-support-section-sources" })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: "about-support-section-medical" }).length).toBeGreaterThan(0);
    expect(renderer.root.findByProps({ testID: "about-support-email" })).toBeDefined();
    expect(renderer.root.findAllByProps({ testID: "about-support-section-app" }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ testID: "about-support-section-account" }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ testID: "about-support-section-limitations" })).toHaveLength(0);
    expect(
      renderer.root.findByProps({ accessibilityLabel: "Ansvarsfraskrivelse" }).props.accessibilityState,
    ).toEqual({ expanded: true });

    const copy = textContent(renderer.root);
    expect(copy).toContain("Kontakt & support");
    expect(copy).toContain("nikolai_91@live.com");
    expect(copy).toContain("Medtag aldrig patientoplysninger");
    expect(copy).not.toContain("Grundlæggende brug af appen og værktøjerne kan registreres");
  });

  test("legacy contact link opens direct actions without redundant Contact section", () => {
    let renderer;
    act(() => { renderer = TestRenderer.create(<AboutSupportScreen initialSection="contact" />); });
    expect(renderer.root.findAllByProps({ testID: "about-support-email" }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ testID: "about-support-report-error" }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ testID: "about-support-studio" }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ testID: "about-support-section-contact" })).toHaveLength(0);
  });

  test("starts every detail closed and keeps only one section open", () => {
    let renderer;
    act(() => {
      renderer = TestRenderer.create(<AboutSupportScreen />);
    });

    expect(renderer.root.findAllByProps({ testID: "about-disclosure-body" })).toHaveLength(0);

    const project = renderer.root.findByProps({ accessibilityLabel: "Om projektet" });
    act(() => project.props.onPress());
    expect(project.props.accessibilityState).toEqual({ expanded: true });
    expect(textContent(renderer.root)).toContain("AmbuAssist samler praktiske værktøjer");

    const privacy = renderer.root.findByProps({ accessibilityLabel: "Privatliv og data" });
    act(() => privacy.props.onPress());
    expect(renderer.root.findByProps({ accessibilityLabel: "Om projektet" }).props.accessibilityState).toEqual({ expanded: false });
    expect(privacy.props.accessibilityState).toEqual({ expanded: true });
    expect(textContent(renderer.root)).not.toContain("AmbuAssist samler praktiske værktøjer");
    expect(textContent(renderer.root)).toContain("Indstillinger og favoritter gemmes lokalt");
    expect(textContent(renderer.root)).toContain("Brugsrapportering til Portal er slået fra");
    expect(textContent(renderer.root)).toContain("15 minutter");
  });

  test("removes disclosure and selection transitions when Reduced Motion is enabled", () => {
    mockUseReducedMotionPreference.mockReturnValue(true);
    let renderer;
    act(() => {
      renderer = TestRenderer.create(<AboutSupportScreen />);
    });

    const toggle = renderer.root.findByProps({ testID: "about-install-toggle" });
    act(() => toggle.props.onPress());

    const motionlessNodes = renderer.root.findAll(
      (node) => node.props.style?.transition === "none",
    );
    expect(motionlessNodes.length).toBeGreaterThan(0);
  });
});
