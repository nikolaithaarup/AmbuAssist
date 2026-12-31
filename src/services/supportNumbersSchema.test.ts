import {
  parseSupportNumbersPayload,
  prepareSupportNumbers,
  type SupportNumber,
} from "./supportNumbersSchema";

function number(
  id: string,
  overrides: Partial<SupportNumber> = {},
): SupportNumber {
  return {
    id,
    nameDa: `Dansk ${id}`,
    nameEn: `English ${id}`,
    phone: "+4512345678",
    sortOrder: 10,
    active: true,
    ...overrides,
  };
}

describe("support-number payload validation", () => {
  test("accepts a valid payload and preserves active support-number data", () => {
    const payload = [
      number("second", { sortOrder: 20 }),
      number("first", { sortOrder: 10 }),
      number("inactive", { active: false }),
    ];

    expect(parseSupportNumbersPayload(payload)).toEqual(payload);
    expect(prepareSupportNumbers(payload)).toEqual([
      payload[1],
      payload[0],
    ]);
  });

  test.each([
    null,
    {},
    [{ id: "missing-fields" }],
    [number("bad-phone", { phone: "" })],
    [number("bad-order", { sortOrder: Number.NaN })],
  ])("rejects a malformed payload", (payload) => {
    expect(parseSupportNumbersPayload(payload)).toBeNull();
  });

  test.each(["+4512345678#1", "+4512345678,100", "+4512345678;1", "tel:+4512345678"])(
    "rejects dialler suffixes or schemes %s", phone => {
      expect(parseSupportNumbersPayload([number("invalid", { phone })])).toBeNull();
    },
  );

  test("invalid dates and malformed activation flags cannot be coerced", () => {
    expect(parseSupportNumbersPayload([number("invalid", { effectiveUntil: "2026-02-29" })])).toBeNull();
    expect(parseSupportNumbersPayload([{ ...number("inactive"), active: "false" }])).toBeNull();
  });

  test("rejects an otherwise valid payload containing one invalid entry", () => {
    const partiallyInvalid = [number("valid"), { ...number("invalid"), phone: 1234 }];
    expect(parseSupportNumbersPayload(partiallyInvalid)).toBeNull();
  });

  test("rejects an oversized remote support-number collection", () => {
    expect(
      parseSupportNumbersPayload(
        Array.from({ length: 501 }, (_, index) => number(String(index))),
      ),
    ).toBeNull();
  });
});
