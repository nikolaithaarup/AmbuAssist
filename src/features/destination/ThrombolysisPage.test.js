import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { Text } from "react-native";
import TrombolysisPage from "../../../app/tools/trombolysis";
import { BUNDLED_HOSPITAL_PHONE_NUMBERS } from "../../data/hospitalPhoneData";
import { strokeSource } from "../../services/operationalContacts";

const mockGetPhone = jest.fn();
const mockDial = jest.fn();
let mockResume;
jest.mock("../../dev/hospitalNumbers", () => ({
  getHospitalPhoneNumber: (...args) => mockGetPhone(...args),
}));
jest.mock("../../services/phoneAction", () => ({ openPhoneNumber: (...args) => mockDial(...args) }));
jest.mock("../../lib/onClockMinute", () => ({
  onClockMinute: callback => { mockResume = callback; return () => { mockResume = null; }; },
}));
jest.mock("../../i18n/useT", () => {
  const { da } = jest.requireActual("../../i18n/strings");
  return { useT: () => ({ lang: "da", t: key => da[key] ?? key }) };
});
jest.mock("../../state/settings", () => ({ useSettings: () => ({ settings: { language: "da" } }) }));
jest.mock("../../services/referenceService", () => ({ getReference: jest.fn().mockResolvedValue(null) }));

const duty = code => ({
  ...BUNDLED_HOSPITAL_PHONE_NUMBERS.find(item => item.id === code + "_trombolyse"),
  active: true, source: strokeSource, scope: code + ":trombolyse",
});

test("Copenhagen 08:00 switches immediately, including after suspension, without mixing numbers", async () => {
  jest.useFakeTimers().setSystemTime(new Date("2027-01-02T06:59:59Z"));
  let renderer;
  try {
    mockGetPhone.mockResolvedValueOnce(duty("RH"));
    await act(async () => { renderer = TestRenderer.create(<TrombolysisPage />); });
    const text = () => renderer.root.findAllByType(Text).flatMap(n => n.props.children).join(" ");
    expect(text()).toContain("Kun voksenkontakt");
    expect(text()).toContain("Under 18 år og EVT");
    expect(text()).toContain(duty("RH").phone);
    const oldAction = renderer.root.findAll(n => n.props.onPress && n.props.label === "Ring op")[0].props.onPress;
    let late;
    mockGetPhone.mockImplementationOnce(() => new Promise(resolve => { late = resolve; }));
    // A suspended page can receive a press before a timer callback.
    jest.setSystemTime(new Date("2027-01-02T07:00:00Z"));
    await act(async () => { await oldAction(); });
    expect(mockDial).not.toHaveBeenCalled();
    expect(text()).toContain("Bispebjerg Hospital");
    expect(text()).not.toContain(duty("RH").phone);
    expect(mockGetPhone).toHaveBeenLastCalledWith("BBH", "trombolyse");
    mockGetPhone.mockResolvedValueOnce(duty("BBH"));
    await act(async () => { mockResume(new Date("2027-01-02T07:01:00Z")); });
    await act(async () => { late(duty("RH")); });
    expect(text()).toContain(duty("BBH").phone);
    expect(text()).not.toContain(duty("RH").phone);
    mockGetPhone.mockResolvedValueOnce({ ...duty("BBH"), specialtyKey: "other" });
    await act(async () => { mockResume(new Date("2027-01-02T07:02:00Z")); });
    expect(text()).not.toContain(duty("BBH").phone);
    expect(text()).toContain("Aktivt nummer ikke bekræftet");
  } finally {
    await act(async () => { renderer?.unmount(); });
    jest.useRealTimers();
  }
});
