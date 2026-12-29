import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { AppState } from "react-native";
import TrombolysisPage from "../../../app/tools/trombolysis";
import { TROMBOLYSIS_COPIES } from "../../data/trombolysisSources";
import { getReference } from "../../services/referenceService";
import { getHospitalPhoneNumber } from "../../dev/hospitalNumbers";
import { openPhoneNumber } from "../../services/phoneAction";
import { ClinicalDisclosure } from "../../ui/ClinicalDisclosure";
import { ToolActionButton, ToolResultRow } from "../../ui/ToolSurface";

jest.mock("../../state/settings", () => ({ useSettings: () => ({ settings: { language: "da" } }) }));
jest.mock("../../services/referenceService", () => ({ getReference: jest.fn().mockResolvedValue(null) }));
jest.mock("../../services/phoneAction", () => ({ openPhoneNumber: jest.fn().mockResolvedValue(true) }));
jest.mock("../../dev/hospitalNumbers", () => ({ getHospitalPhoneNumber: jest.fn() }));

jest.setTimeout(15_000);

let screen;
let onResume;
const rh = { hospitalCode: "RH", specialtyKey: "trombolyse", phone: "RH-phone" };
const bbh = { hospitalCode: "BBH", specialtyKey: "trombolyse", phone: "BBH-phone" };
const call = () => screen.root.findByType(ToolActionButton).props;
const noCall = () => expect(screen.root.findAllByType(ToolActionButton)).toHaveLength(0);

async function renderTool() {
  await act(async () => { screen = TestRenderer.create(<TrombolysisPage />); });
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2027-01-02T06:59:59Z") });
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
    onResume = () => listener("active");
    return { remove: jest.fn() };
  });
  getHospitalPhoneNumber.mockImplementation(async (code) => code === "RH" ? rh : bbh);
});

afterEach(async () => {
  await act(async () => { screen?.unmount(); });
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test("shows Copenhagen time and local sources offline, then hides the old number at 08:00", async () => {
  await renderTool();
  expect(call().accessibilityLabel).toContain("RH-phone");
  const values = screen.root.findAllByType(ToolResultRow).map((row) => row.props.value);
  expect(values).toEqual(["RH-phone", expect.stringMatching(/07[.:]59/), expect.stringMatching(/08[.:]00/)]);
  expect(screen.root.findByType(ClinicalDisclosure).props.sources.map((s) => new URL(s.url).hostname))
    .toEqual(["www.sundhed.dk", "nnbv.dk", "drive.google.com"]);

  let resolve;
  getHospitalPhoneNumber.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(getHospitalPhoneNumber).toHaveBeenLastCalledWith("BBH", "trombolyse");
  noCall();
  await act(async () => { resolve(bbh); });
  expect(call().accessibilityLabel).toContain("BBH-phone");
});

test("a stale tap refreshes the hospital without calling either number", async () => {
  await renderTool();
  jest.setSystemTime(new Date("2027-01-02T07:00:01Z"));
  await act(async () => { await call().onPress(); });
  expect(openPhoneNumber).not.toHaveBeenCalled();
  await act(async () => { await call().onPress(); });
  expect(openPhoneNumber).toHaveBeenCalledWith("BBH-phone");
});

test("a late result cannot replace the new duty after resuming from the background", async () => {
  let resolve;
  getHospitalPhoneNumber.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  await renderTool();
  jest.setSystemTime(new Date("2027-01-02T07:01:00Z"));
  await act(async () => { onResume(); });
  await act(async () => { resolve(rh); });
  expect(call().accessibilityLabel).toContain("BBH-phone");
});

test.each([bbh, { ...rh, specialtyKey: "trombolyse_born" }])(
  "never offers a different hospital or unrelated fallback specialty",
  async (contact) => {
    getHospitalPhoneNumber.mockResolvedValueOnce(contact);
    await renderTool();
    noCall();
  },
);

test("the legacy reference is shown once with the dated label, alongside new remote references", async () => {
  const prior = TROMBOLYSIS_COPIES[0];
  getReference.mockResolvedValueOnce({ sources: [
    { ...prior, subtitle: { da: "Old label", en: "Old label" } },
    { ...prior, id: "additional", url: undefined },
  ] });
  await renderTool();
  const sources = screen.root.findByType(ClinicalDisclosure).props.sources;
  expect(sources.map((source) => source.id)).toEqual(["regionh-stroke-duty", "nnbv-paediatric-stroke", "1", "additional"]);
  expect(sources[2].subtitle).toContain("v18");
});

test("an updated instruction at a new URL replaces the bundled copy with the same ID", async () => {
  const prior = TROMBOLYSIS_COPIES[0];
  const url = "https://example.test/updated";
  getReference.mockResolvedValueOnce({ sources: [{ ...prior, url: { da: url, en: url } }] });
  await renderTool();
  const sources = screen.root.findByType(ClinicalDisclosure).props.sources;
  expect(sources.filter((s) => s.id === prior.id).map((s) => s.url)).toEqual([url]);
});
