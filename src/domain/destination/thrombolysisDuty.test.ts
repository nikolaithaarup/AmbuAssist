import { getThrombolysisDuty } from "./thrombolysisDuty";
import { HOSPITAL_PHONE_FALLBACK } from "../../data/hospitalNumbersFallback";

describe("adult thrombolysis duty in Copenhagen civil time", () => {
  test.each([
    ["2026-12-31T07:30:00Z", "RH", "2027-01-01T07:00:00Z"],
    // Two odd start dates in a row at New Year. Midnight does not start a duty.
    ["2026-12-30T23:00:00Z", "BBH", "2026-12-31T07:00:00Z"],
    ["2026-12-31T23:00:00Z", "RH", "2027-01-01T07:00:00Z"],
    ["2027-01-01T07:00:00Z", "RH", "2027-01-02T07:00:00Z"],
    ["2027-01-02T06:59:59.999Z", "RH", "2027-01-02T07:00:00Z"],
    ["2027-01-02T07:00:00Z", "BBH", "2027-01-03T07:00:00Z"],
    ["2028-02-29T06:59:59Z", "BBH", "2028-02-29T07:00:00Z"],
    ["2028-02-29T07:00:00Z", "RH", "2028-03-01T07:00:00Z"],
    // Shift spanning the spring jump lasts 23 hours.
    ["2027-03-27T07:00:00Z", "RH", "2027-03-28T06:00:00Z"],
    ["2027-03-28T05:59:59.999Z", "RH", "2027-03-28T06:00:00Z"],
    ["2027-03-28T06:00:00Z", "BBH", "2027-03-29T06:00:00Z"],
    // Shift spanning the repeated autumn hour lasts 25 hours.
    ["2027-10-30T06:00:00Z", "BBH", "2027-10-31T07:00:00Z"],
    ["2027-10-31T00:30:00Z", "BBH", "2027-10-31T07:00:00Z"],
    ["2027-10-31T01:30:00Z", "BBH", "2027-10-31T07:00:00Z"],
    ["2027-10-31T07:00:00Z", "RH", "2027-11-01T07:00:00Z"],
  ])("%s → %s until %s", (instant, hospitalCode, change) => {
    expect(getThrombolysisDuty(new Date(instant))).toEqual({ hospitalCode, switchAt: new Date(change) });
  });

  test("the bundled duty contacts match the May 2026 notice, separately from the child contact", () => {
    const number = (hospitalCode: string, specialtyKey: string) => HOSPITAL_PHONE_FALLBACK.find(
      (row) => row.hospitalCode === hospitalCode && row.specialtyKey === specialtyKey,
    )?.phone;
    expect(number("BBH", "trombolyse")).toBe("+4529203449");
    expect(number("RH", "trombolyse")).toBe("+4535456381");
    expect(number("RH", "trombolyse_born")).toBe("+4535450688");
  });
});
