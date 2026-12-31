import { assessNihss, maxima, untestable } from "./nihss";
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
  // The formal maximum is an arithmetic bound. The all-maxima fixture
  // contradicts item 7 because no limb moves.
  expect(maxima).toEqual(full);
  expect(Object.values(maxima).reduce((a, b) => a + b, 0)).toBe(42);
  expect(assessNihss(full)).toEqual({
    total: null,
    unknown: ["5L", "5R", "6L", "6R", "7"],
  });
  expect(assessNihss({ ...full, "7": 0 }).total).toBe(40);
  expect(assessNihss({ ...zero, "1a": 3 })).toEqual({
    total: null,
    unknown: ["8", "9"],
  });
  expect([...untestable]).toEqual(["5L", "5R", "6L", "6R", "7", "10"]);
});
test("item 7 cannot count more limbs than can move, weaker limbs are not auto-scored", () => {
  const oneMoves = { ...zero, "5L": 4, "5R": 4, "6L": 4, "6R": 1 };
  expect(assessNihss({ ...oneMoves, "7": 2 }).total).toBeNull();
  expect(assessNihss({ ...oneMoves, "7": 1 }).total).toBe(14);
  expect(assessNihss({ ...oneMoves, "6L": 1, "7": 2 }).total).toBe(12);
});
test("item 9 global aphasia conflicts with following one or both commands", () => {
  for (const commands of [0, 1]) {
    expect(assessNihss({ ...zero, "1c": commands, "9": 3 })).toEqual({
      total: null, unknown: ["1c", "9"],
    });
  }
  expect(assessNihss({ ...zero, "1b": 2, "1c": 2, "9": 3, "10": 2 }).total).toBe(9);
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
