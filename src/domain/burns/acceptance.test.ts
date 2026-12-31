import { adultBurnEstimateMl } from "./calculations";
import { estimateFractionalTbsa, parseBurnNumber } from "./selection";

test("the RH page 2 adult example is reproduced with no rate or paediatric result", () => {
  expect(adultBurnEstimateMl("adult", 80, 20)).toBe(4800);
  expect(adultBurnEstimateMl("adult", 80, 19.999)).toBeNull();
  expect(adultBurnEstimateMl("adult", 80, 20.25)).toBe(4860);
  for (const n of [null, 0, 10, 20, 27, 100]) {
    expect(adultBurnEstimateMl("child", 25, n)).toBeNull();
  }
  for (const invalid of [null, NaN, Infinity, -1, 0, 501]) {
    expect(adultBurnEstimateMl("adult", invalid, 20)).toBeNull();
    expect(adultBurnEstimateMl("adult", 80, invalid)).toBeNull();
  }
});

test("front, back and quarter areas enter the formula once without intermediate rounding", () => {
  const tbsa = estimateFractionalTbsa("adult", {
    backTorso: 1, "leftArm:front": 1, "leftArm:back": 0.25,
  });
  expect(tbsa).toBe(23.625);
  expect(adultBurnEstimateMl("adult", parseBurnNumber("72,5", 500), tbsa)).toBe(5138.4375);
  expect(parseBurnNumber("19,9999", 100, true)).toBeNull();
});
