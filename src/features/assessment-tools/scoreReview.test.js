import React from "react";
import Renderer, { act } from "react-test-renderer";
import { Text } from "react-native";
import { da, en } from "../../i18n/strings";
import { AssessmentQuestionCard, AssessmentResultCard } from "../assessment-flow/AssessmentFlow";
import ApgarContent from "./ApgarContent";
import FlaccContent from "./FlaccContent";
import BvcContent from "./BvcContent";
import PressContent from "./PressContent";
import NihssContent from "./NihssContent";
import WellsDvt from "../../../app/tools/assessment-tools/wells-dvt";
import SpinalTraumaFlow from "../../../app/tools/assessment-tools/spinal-trauma";

jest.mock("../../i18n/useT", () => {
  const { da } = jest.requireActual("../../i18n/strings");
  return { useT: () => ({ t: (key) => da[key] ?? key }) };
});
jest.mock("../../services/referenceService", () => ({ getReference: async () => null }));
jest.mock("../../state/settings", () => ({ useSettings: () => ({ settings: { language: "da" } }) }));
jest.mock("../../ui/haptics", () => ({ hapticReset: jest.fn(), hapticToolOpen: jest.fn() }));

let renderer;
async function render(Content) {
  await act(async () => { renderer = Renderer.create(<Content lang="da" reference={null} />); });
}
afterEach(() => { if (renderer) act(() => renderer.unmount()); renderer = null; });
function current() { return renderer.root.findByType(AssessmentQuestionCard).props; }
function choose(value) {
  const question = current();
  expect(question.choices.some((choice) => choice.value === value)).toBe(true);
  act(() => question.onSelect(value));
}
function result() { return renderer.root.findByType(AssessmentResultCard).props; }
function visible() {
  return renderer.root.findAllByType(Text).map((node) => [node.props.children].flat().filter((v) => typeof v === "string").join(" ")).join(" ");
}

test.each([[ApgarContent, 5], [FlaccContent, 5], [BvcContent, 6], [WellsDvt, 10]])(
  "unavailable items withhold the total and risk interpretation for %p",
  async (Content, count) => {
    await render(Content);
    choose(null);
    for (let i = 1; i < count; i++) choose(Content === WellsDvt ? false : 0);
    expect(result()).toMatchObject({ score: "—", interpretation: "Ufuldstændig vurdering" });
  },
);

test("Apgar pulse options include 100 and values above 140, preserve red flags even at total 8", async () => {
  for (const language of [da, en]) {
    expect(language.apgar_pulse_1).toBe("1–99/min");
    expect(language.apgar_pulse_2).toBe("≥100/min");
  }
  await render(ApgarContent);
  choose(2);
  expect(current().choices.map((item) => item.label)).toContain("≥100/min");
  choose(0);
  expect(visible()).toContain("Ingen hjerteaktion");
  choose(2); choose(2); choose(2);
  expect(result().score).toContain("8 / 10");
  expect(result().interpretation).not.toContain("normal");
  expect(visible()).toContain("Ingen hjerteaktion");
});

test("FLACC disinterest is a one-point observation, zero cannot exclude pain", async () => {
  await render(FlaccContent);
  expect(current().choices.find((item) => item.value === 1).label).toContain("uinteresseret");
  for (let i = 0; i < 5; i++) choose(0);
  expect(result().interpretation).toContain("Smerter kan ikke udelukkes");
});

test("PreSS preserves positive signs when part of the examination is unavailable", async () => {
  await render(PressContent);
  choose(1);
  expect(visible()).toContain("Neurologiske fund");
  choose(null);
  for (let i = 2; i < 4; i++) choose(0);
  expect(result().score).toBe("—");
  expect(visible()).toContain("Neurologiske fund");
  expect(visible()).not.toContain("Ingen fund markeret");
});

test("negative PreSS part 1 stops without claiming exclusion", async () => {
  await render(PressContent);
  for (let i = 0; i < 4; i++) choose(0);
  expect(result().interpretation).toContain("kan ikke udelukkes");
  expect(result().score).not.toContain("del 2");
});

test("positive PreSS part 1 carries arm drift into part 2 without a second arm question", async () => {
  await render(PressContent);
  [0, 1, 0, 0, 1, 0].forEach(choose);
  expect(result().score).toContain("del 2: 2");
  expect(result().interpretation).toContain("mulig storkarsokklusion");
});

test("PreSS includes head deviation and the full set of other findings in both languages", async () => {
  expect(en.press_p1_other_title).toMatch(/Leg weakness.*visual field/);
  expect(en.press_p2_gaze_title).toMatch(/Head or eye deviation/);
  await render(PressContent);
  [0, 1, 0].forEach(choose);
  expect(current().title).toMatch(/Kraftnedsættelse i ben.*synsfeltsudfald/);
  choose(0);
  choose(0);
  expect(current().title).toMatch(/Hoveddeviation.*blikdeviation/);
  choose(1);
  expect(result().score).toContain("del 2: 2");
});

test("NICE NG158 DVT item uses 12 weeks, ≥3 cm and a two-level result only", async () => {
  await render(WellsDvt);
  choose(true); choose(false);
  expect(current().title).toContain("12 uger");
  choose(true); choose(false); choose(false);
  expect(current().title).toContain("≥ 3 cm");
  for (let i = 5; i < 10; i++) choose(false);
  expect(result().interpretation).toContain("DVT sandsynlig");
  expect(result().interpretation).not.toContain("Moderat");
});

test("adult spinal flow requires eligible scope and withholds an uncertain negative", async () => {
  await render(SpinalTraumaFlow);
  expect(visible()).toContain("48 timer");
  choose("no");
  expect(result().score).toBe("Ingen anbefaling");
  act(() => result().onRestart());
  choose("yes"); choose("no"); choose("no"); choose("unavailable");
  expect(result().score).toBe("Ingen anbefaling");
});

test("NIHSS flags contradictory items without displaying their raw sum", async () => {
  expect(en.nihss_11_opt_severe).toContain("Profound hemi-inattention or");
  expect(da.nihss_11_opt_severe).toContain("halvsidig uopmærksomhed eller");
  await render(NihssContent);
  [3, 2, 2, 2, 3, 3, 4, 4, 4, 4, 2, 2, 3, 2, 2].forEach(choose);
  expect(result().score).toBe("Ingen totalscore");
  expect(result().interpretation).toContain("5L, 5R, 6L, 6R, 7");
  act(() => result().onRestart());
  [0, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 2, 0].forEach(choose);
  expect(result().score).toBe("Ingen totalscore");
  expect(result().interpretation).toContain("1c, 9");
});
