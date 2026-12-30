import { assessNihss, untestable } from "./nihss";
const full = {
  "1a": 3,
  "1b": 2,
  "1c": 2,
  "2": 2,
  "3": 3,
  "4": 3,
  "5L": 4,
  "5R": 4,
  "6L": 4,
  "6R": 4,
  "7": 2,
  "8": 2,
  "9": 3,
  "10": 2,
  "11": 2,
};
const zero = Object.fromEntries(Object.keys(full).map((id) => [id, 0]));
test("15 entries, 0 to 42, no score on missing or contradictory data", () => {
  expect(assessNihss(zero).total).toBe(0);
  expect(assessNihss(full).total).toBe(42);
  expect(assessNihss({ ...zero, "1a": 3 })).toEqual({
    total: null,
    unknown: ["8", "9"],
  });
  expect([...untestable]).toEqual(["5L", "5R", "6L", "6R", "7", "10"]);
});
test.each(Object.keys(full))("item %s must have a valid score", (id) => {
  for (const answer of [
    undefined,
    "UN" as const,
    "incomplete" as const,
    -1,
    NaN,
    0.5,
    5,
  ]) {
    expect(assessNihss({ ...zero, [id]: answer }).total).toBeNull();
  }
});
