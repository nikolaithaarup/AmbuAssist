import { STREET_SAMPLE } from "../../features/destination/data/byen";
import { deriveAutomaticRoutingStrategy, matchManualLocation } from "./automaticRouting";

const match = (input: string) => matchManualLocation(input, STREET_SAMPLE, ["Valby"]);
test("manual lookup supports no-comma addresses and reviewed parity/area", () => {
  expect(match("Jagtvej 119 2200 København N")).toMatchObject({
    displayedHouseNumber: "119", route: { status: "single", officialBydel: "Nørrebro - ydre" },
  });
  expect(match("Skellet 2 2500 Valby")).toEqual({ area: "region", kommune: "Valby" });
  expect(match("Rødkilde Plads 1Z 2720 Vanløse")).toMatchObject({
    displayedHouseNumber: "1Z", route: { status: "single", officialBydel: "Vanløse" },
  });
});
test("garden names retain embedded digits and accept a true trailing postcode", () => {
  expect(match("Hf. 1907 Kongelundsvej")).toMatchObject({
    street: "Hf. 1907 Kongelundsvej", displayedHouseNumber: "", route: { status: "single" },
  });
  expect(match("Haveforeningen 1907 Kongelundsvej 12A 2300 København S")).toMatchObject({
    street: "Hf. 1907 Kongelundsvej", displayedHouseNumber: "12A", postcode: "2300",
    route: { status: "single" },
  });
  expect(deriveAutomaticRoutingStrategy({
    street: "Hf. Opdigtet", postcode: "2300", city: "København S", municipalityCode: "0101",
  }, STREET_SAMPLE).area).toBe("unresolved");
});
