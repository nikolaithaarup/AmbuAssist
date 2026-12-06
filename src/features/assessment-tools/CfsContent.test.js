import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { Text } from "react-native";

jest.mock("../../i18n/useT", () => ({ useT: () => ({ t: (key) => key }) }));
jest.mock("../../ui/haptics", () => ({ hapticReset: jest.fn() }));

const CfsContent = require("./CfsContent").default;

test("definitions are visible before selection and choosing or resetting never hides them", () => {
  let renderer;
  act(() => { renderer = TestRenderer.create(<CfsContent lang="da" reference={null} />); });
  try {
    const root = renderer.root;
    const level = (n) => root.findAllByProps({ testID: `cfs-level-${n}` }).find(node => typeof node.props.onPress === "function");
    const definition = (n) => root.findAllByType(Text).some(node => node.props.children === `cfs_${n}_desc`);
    for (let n = 1; n <= 9; n++) expect(definition(n)).toBe(true);
    expect(root.findAllByProps({ testID: "cfs-selection" })).toHaveLength(0);
    act(() => level(5).props.onPress());
    expect(level(5).props.accessibilityState.checked).toBe(true);
    expect(level(6).props.accessibilityState.checked).toBe(false);
    expect(definition(6)).toBe(true);
    act(() => root.findAllByProps({ accessibilityLabel: "reset" }).find(node => typeof node.props.onPress === "function").props.onPress());
    expect(level(5).props.accessibilityState.checked).toBe(false);
    expect(root.findAllByProps({ testID: "cfs-selection" })).toHaveLength(0);
    expect(definition(5)).toBe(true);
  } finally {
    act(() => renderer.unmount());
  }
});
