import { toNum } from "./parsing";

describe("weight/joule/dose parsing", () => {
  test.each([
    ["1", 1],
    ["1,5", 1.5],
    ["1.5", 1.5],
    [" 01,250 ", 1.25],
  ])("parses %p as %s", (input, expected) => {
    expect(toNum(input)).toBe(expected);
  });

  test.each(["", "   ", "not-a-number", "Infinity", "1,2,3", " 1 000,5 ", "-2,5", "1e2", "0x1f", "1.", "12,", "+5", "0.0000000000001", "1234567890123"])(
    "returns NaN for %p",
    (input) => {
      expect(toNum(input)).toBeNaN();
    },
  );
});
