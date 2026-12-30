import { tOr } from "./stateHelpers";

describe("weight/joule/dose state helpers", () => {
  test("uses translated text or the existing fallback", () => {
    expect(tOr((key) => (key === "known" ? "Translated" : key), "known", "Fallback")).toBe("Translated");
    expect(tOr((key) => key, "missing", "Fallback")).toBe("Fallback");
  });
});
