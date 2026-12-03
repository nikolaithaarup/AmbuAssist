import { rankLocationSuggestions } from "./locationSuggestions";
describe("manual location suggestions", () => {
  const names = ["Hillerød", "Hørsholm", "Hillerødvej", "Frederiksberg Allé", "Nørrebrogade"];
  test("ranks exact and prefix matches before approximate spelling", () => expect(rankLocationSuggestions(names,"Hillerød")).toEqual(["Hillerød","Hillerødvej"]));
  test("allows Danish transliteration and one typo as suggestions only", () => { expect(rankLocationSuggestions(names,"Noerrebrogade")).toContain("Nørrebrogade"); expect(rankLocationSuggestions(names,"Hilleroed")).toContain("Hillerød"); expect(rankLocationSuggestions(names,"Nørrebrogad")).toContain("Nørrebrogade"); });
  test("suggests the canonical street for input with house number", () => expect(rankLocationSuggestions(names,"Frederiksberg Alle 13A")).toEqual(["Frederiksberg Allé"]));
  test("does not guess unrelated short text", () => expect(rankLocationSuggestions(names,"xyz")).toEqual([]));
});
