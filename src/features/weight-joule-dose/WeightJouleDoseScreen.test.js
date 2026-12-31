import React from "react";
import Renderer, { act } from "react-test-renderer";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SettingsProvider } from "../../state/settings";
import { PrimaryButton } from "../../ui/Ui";
import { WeightJouleDoseScreen } from "./WeightJouleDoseScreen";
import { Header } from "./components/Header";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("./components/AgeWeightRuler", () => ({ AgeWeightRuler: () => null }));

const synthetic = {
  id: "med_trial", enabled: true, name: "Synthetic",
  doseUnit: "mg", dosePerKg: 0.25, maxDose: 5, concentration: 25, concUnit: "mg",
};
const saved = (med) => JSON.stringify({ version: 2, language: "en", meds: [med] });

let ui;
async function render(raw = saved(synthetic)) {
  AsyncStorage.getItem.mockResolvedValueOnce(raw);
  await act(async () => {
    ui = Renderer.create(<SettingsProvider><WeightJouleDoseScreen /></SettingsProvider>);
  });
}
beforeEach(() => jest.clearAllMocks());
afterEach(async () => {
  if (ui) await act(async () => ui.unmount());
  ui = null;
});
function control(testID) {
  return ui.root.findAllByProps({ testID })[0];
}
function press(id) { act(() => control(id).props.onPress()); }
function type(id, text) { act(() => control(id).props.onChangeText(text)); }
function openSettings() {
  act(() => ui.root.findByType(Header).props.onRightPress());
  press("wjd-med-expand-med_trial");
}

it("blocks an invalid measured value without reusing an estimate or a previous confirmation", async () => {
  await render();
  type("wjd-input-age", "5");
  expect(control("wjd-result-med_trial")).toBeUndefined();
  press("wjd-check-med_trial");
  expect(control("wjd-result-med_trial")).toBeDefined();
  type("wjd-input-weight", "invalid");
  expect(control("wjd-result-med_trial")).toBeUndefined();
  expect(control("wjd-check-med_trial")).toBeUndefined();
  type("wjd-input-age", "6");
  expect(control("wjd-input-weight").props.value).toBe("invalid");
  expect(control("wjd-check-med_trial")).toBeUndefined();
  type("wjd-input-weight", "18,5");
  expect(control("wjd-result-med_trial")).toBeUndefined();
  expect(control("wjd-check-med_trial").props.accessibilityState.checked).toBe(false);
  press("wjd-check-med_trial");
  const rendered = JSON.stringify(control("wjd-result-med_trial").findAllByType("Text").map((node) => node.props.children));
  expect(rendered).toContain("4,625");
  expect(rendered).toContain("0,185");
  expect(JSON.stringify(AsyncStorage.setItem.mock.calls)).not.toContain("18,5");
});

it("converts actual unsaved editor values atomically, saves the new unit, and blocks erased caps", async () => {
  await render();
  openSettings();
  type("wjd-med-dosePerKg-med_trial", "0,015");
  type("wjd-med-maxDose-med_trial", "3,5");
  press("wjd-med-doseUnit-med_trial-ug");
  expect(control("wjd-med-dosePerKg-med_trial").props.value).toBe("15");
  expect(control("wjd-med-maxDose-med_trial").props.value).toBe("3500");
  expect(control("wjd-med-concentration-med_trial").props.value).toBe("25");
  press("wjd-med-concUnit-med_trial-g");
  expect(control("wjd-med-concentration-med_trial").props.value).toBe("0,025");
  await act(async () => ui.root.findByType(PrimaryButton).props.onPress());
  const persisted = JSON.parse(AsyncStorage.setItem.mock.calls.at(-1)[1]);
  expect(persisted.meds).toEqual([{ ...synthetic, dosePerKg: 15, maxDose: 3500, doseUnit: "ug", concentration: 0.025, concUnit: "g" }]);
  openSettings();
  type("wjd-med-maxDose-med_trial", "");
  expect(ui.root.findByType(PrimaryButton).props.disabled).toBe(true);
  press("wjd-med-doseUnit-med_trial-IE");
  expect(control("wjd-med-dosePerKg-med_trial").props.value).toBe("");
  expect(control("wjd-med-concentration-med_trial").props.value).toBe("");
  type("wjd-med-dosePerKg-med_trial", "10");
  type("wjd-med-concentration-med_trial", "50");
  expect(ui.root.findByType(PrimaryButton).props.disabled).toBe(true);
  type("wjd-med-maxDose-med_trial", "100");
  expect(ui.root.findByType(PrimaryButton).props.disabled).toBe(false);
});

it("holds unresolved default configurations and never invents an adrenaline volume", async () => {
  await render(null);
  type("wjd-input-weight", "20");
  for (const id of ["ketamine", "heparin", "amiodarone", "fentanyl"]) {
    expect(control(`wjd-row-${id}`)).toBeDefined();
    expect(control(`wjd-check-${id}`)).toBeUndefined();
    expect(control(`wjd-result-${id}`)).toBeUndefined();
  }
  press("wjd-check-adrenaline_iv");
  const result = JSON.stringify(control("wjd-result-adrenaline_iv").findAllByType("Text").map((node) => node.props.children));
  expect(result).toContain("0,2");
  expect(result).not.toContain("mL");
});

it.each([
  "not-json", saved({ ...synthetic, maxDose: null }), saved({ ...synthetic, maxDose: 0 }),
  saved({ ...synthetic, concUnit: undefined }), saved({ ...synthetic, doseUnit: "IE" }),
  saved({ ...synthetic, id: "amiodarone", maxDose: undefined }),
  JSON.stringify({ version: 1, meds: [{ id: "med_v1", name: "Legacy", enabled: true, mgPerKg: 2, maxMg: -1 }] }),
])("does not restore defaults, remove caps or overwrite malformed storage %p", async (raw) => {
  await render(raw);
  type("wjd-input-weight", "20");
  expect(control("wjd-compact-doses")).toBeUndefined();
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
});

it("does not replace settings when a storage read throws", async () => {
  AsyncStorage.getItem.mockRejectedValueOnce(new Error("storage denied"));
  await act(async () => {
    ui = Renderer.create(<SettingsProvider><WeightJouleDoseScreen /></SettingsProvider>);
  });
  expect(control("wjd-compact-doses")).toBeUndefined();
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
});

it("keeps configured rows when a write fails and shows the unsaved status", async () => {
  AsyncStorage.setItem.mockRejectedValueOnce(new Error("storage full"));
  await render();
  type("wjd-input-weight", "20");
  expect(control("wjd-row-med_trial")).toBeDefined();
  expect(JSON.stringify(ui.toJSON())).toContain("Settings not saved");
});

it("retains a fractional measurement on age edits, revokes checks, and blocks an unsupported estimate", async () => {
  await render();
  type("wjd-input-weight", "12,75");
  press("wjd-check-med_trial");
  expect(control("wjd-result-med_trial")).toBeDefined();
  type("wjd-input-age", "12");
  expect(control("wjd-input-weight").props.value).toBe("12,75");
  expect(control("wjd-result-med_trial")).toBeUndefined();
  expect(control("wjd-check-med_trial").props.accessibilityState.checked).toBe(false);
  type("wjd-input-weight", "");
  expect(control("wjd-measure-weight")).toBeDefined();
  expect(control("wjd-energy-check")).toBeUndefined();
  expect(control("wjd-check-med_trial")).toBeUndefined();
  type("wjd-input-age", "10");
  expect(control("wjd-energy-check")).toBeDefined();
  expect(control("wjd-check-med_trial")).toBeDefined();
});

it("withholds the reviewed dose-only row if saved settings introduce a strength", async () => {
  await render(saved({ ...synthetic, id: "adrenaline_iv", name: "Adrenaline (IV)",
    dosePerKg: 0.01, maxDose: 1, concentration: 1 }));
  type("wjd-input-weight", "20");
  expect(control("wjd-row-adrenaline_iv")).toBeDefined();
  expect(control("wjd-check-adrenaline_iv")).toBeUndefined();
  expect(control("wjd-result-adrenaline_iv")).toBeUndefined();
});
