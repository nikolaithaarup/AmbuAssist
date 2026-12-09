import { estimateFractionalTbsa, parseBurnNumber, getBurnZoneFraction, setBurnSurfaceFraction, setWholeBurnZoneFraction } from "./selection";
import { calculateTbsa, getBurnZones, calculateBurnFluids } from "./calculations";

describe("burn selection", () => {
  test.each(["adult", "child"] as const)("whole-zone totals match the existing %s model", age => {
    const ids = getBurnZones(age).map(zone => zone.id);
    expect(estimateFractionalTbsa(age, Object.fromEntries(ids.map(id => [id, 1])))).toBe(calculateTbsa(age, ids));
    expect(estimateFractionalTbsa(age, Object.fromEntries(ids.map(id => [id, 1])))).toBe(100);
  });
  test("fractions are counted once per canonical zone and zero removes it", () => {
    expect(estimateFractionalTbsa("adult", { leftArm: 0.5, frontTorso: 0.25, backTorso: 1, rightLeg: 0 })).toBe(27);
    expect(estimateFractionalTbsa("child", { head: 0.5, leftLeg: 0.25, perineum: 1 })).toBe(12.5);
    expect(estimateFractionalTbsa("adult", { head: 2, unknown: 1 })).toBe(0);
  });
  test.each(["", "-5", "1.2.3", "12kg", "101", "Infinity"])("invalid TBSA %s does not produce a result", value => {
    expect(parseBurnNumber(value, 100, true)).toBeNull();
  });
  test("manual values accept decimal comma, preserve zero and bound weight", () => {
    expect(parseBurnNumber("12,5", 100, true)).toBe(12.5);
    expect(parseBurnNumber("0", 100, true)).toBe(0);
    expect(parseBurnNumber("0", 500)).toBeNull();
    expect(parseBurnNumber("250", 500)).toBe(250);
    expect(parseBurnNumber("501", 500)).toBeNull();
  });
  test.each(["adult", "child"] as const)("independent surfaces and whole region shortcuts remain bounded for %s", age => {
    let fractions = setBurnSurfaceFraction({}, "leftArm", "front", 1);
    expect(estimateFractionalTbsa(age, fractions)).toBe(4.5);
    fractions = setBurnSurfaceFraction(fractions, "leftArm", "back", 0.25);
    expect(estimateFractionalTbsa(age, fractions)).toBe(5.625);
    expect(getBurnZoneFraction(fractions,"leftArm")).toBe(0.625);
    fractions = setWholeBurnZoneFraction(fractions, "leftArm", 1);
    expect(estimateFractionalTbsa(age, fractions)).toBe(9);
    fractions = setBurnSurfaceFraction(fractions, "leftArm", "front", 0);
    expect(estimateFractionalTbsa(age, fractions)).toBe(4.5);
    fractions = setWholeBurnZoneFraction(fractions, "leftArm", 0);
    expect(estimateFractionalTbsa(age, fractions)).toBe(0);
    const all = getBurnZones(age).reduce((state, zone) => setWholeBurnZoneFraction(state, zone.id, 1), fractions);
    expect(estimateFractionalTbsa(age, all)).toBe(100);
  });
  test("trunk front and back add independently and unknown sides are ignored", () => {
    expect(estimateFractionalTbsa("adult", { frontTorso: 0.5, backTorso: 1, "frontTorso:front": 1 })).toBe(27);
    expect(estimateFractionalTbsa("adult", { "leftLeg:front": 0.25, "leftLeg:back": 2 })).toBe(2.25);
  });
  test("fluid formula is unchanged for the selected TBSA", () => {
    const tbsa = estimateFractionalTbsa("adult", { frontTorso: 1, rightLeg: 0.5 });
    expect(calculateBurnFluids(80, tbsa)).toMatchObject({ modifiedParklandTotal: 6480, firstEightHours: 3240, nextSixteenHours: 3240, firstHourRate: 405, laterHourRate: 202.5 });
  });
});
