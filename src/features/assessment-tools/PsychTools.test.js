import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { Text } from "react-native";
import AbcStampContent from "./AbcStampContent";
import BvcContent from "./BvcContent";

jest.mock("../../i18n/useT", () => {
  const { da } = jest.requireActual("../../i18n/strings");
  return { useT: () => ({ t: (key) => da[key] ?? key }) };
});
jest.mock("../../ui/haptics", () => ({ hapticReset: jest.fn(), hapticToolOpen: jest.fn() }));

function visibleText(root) {
  return root.findAllByType(Text).flatMap((node) => [node.props.children].flat()).filter((value) => typeof value === "string").join(" ");
}

describe("psychiatric assessment tools", () => {
  let renderer;
  afterEach(() => { act(() => renderer?.unmount()); });

  test("ABC-STAMP is an eight-area observation guide without a score", () => {
    act(() => { renderer = TestRenderer.create(<AbcStampContent lang="da" reference={null} />); });
    const text = visibleText(renderer.root);
    expect(text).toContain("Observationsstøtte, ikke en score.");
    const headings = ["A · Fremtoning", "B · Adfærd", "C · Kognition", "S · Tale",
      "T · Tanker", "A · Affekt", "M · Stemningsleje", "P · Perception"];
    let previousIndex = -1;
    for (const heading of headings) {
      expect(text.indexOf(heading)).toBeGreaterThan(previousIndex);
      previousIndex = text.indexOf(heading);
    }
    expect(text).toContain("vrangforestillinger eller selvmordstanker");
    expect(text).toContain("lyd, syn, berøring eller lugt");
    expect(text).not.toContain("C · Kommunikation");
    expect(text).not.toMatch(/7\/7|8\/8/);
  });

  test.each([
    [0, "Lav risiko"], [1, "Moderat risiko"], [2, "Moderat risiko"],
    [3, "Høj risiko"], [6, "Høj risiko"],
  ])("BVC computes %i / 6 from six choices", (present, risk) => {
    act(() => { renderer = TestRenderer.create(<BvcContent lang="da" reference={null} />); });
    expect(visibleText(renderer.root)).toContain("kendt vanlig adfærd");
    for (let index = 0; index < 6; index += 1) {
      expect(visibleText(renderer.root)).toContain(`Trin ${index + 1} af 6`);
      if (index === 3) expect(visibleText(renderer.root)).toContain("Hævet stemme alene tæller ikke her.");
      const label = index < present ? "Ja" : "Nej";
      act(() => renderer.root.findAllByProps({ accessibilityLabel: label }).find((node) => typeof node.props.onPress === "function").props.onPress());
    }
    const result = visibleText(renderer.root);
    expect(result).toContain(`BVC: ${present} / 6`);
    expect(result).not.toContain(risk);
    expect(result).toContain("Klinisk fortolkning er tilbageholdt");
  });
});
