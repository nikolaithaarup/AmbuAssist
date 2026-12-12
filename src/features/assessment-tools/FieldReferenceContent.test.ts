import { fieldReferences } from "./FieldReferenceContent";

test("the Danish and English psychiatry cards distinguish grounds and examination deadlines", () => {
  const section = (lang: "da" | "en") => fieldReferences[lang].law.sections.find(({ id }) => id === "psychiatry");
  const da = section("da")?.paragraphs.join(" ");
  const en = section("en")?.paragraphs.join(" ");
  expect(da).toMatch(/højst 7 dage ved gule papirer og 24 timer ved røde/);
  expect(en).toMatch(/7 days for yellow forms and 24 hours for red forms/);
  expect(en).toContain("psychosis or an equivalent condition");
  expect(en).toContain("the patient must be received immediately");
});
