import { fieldReferences } from "./FieldReferenceContent";

test("the Danish and English psychiatry cards distinguish grounds and examination deadlines", () => {
  const section = (lang: "da" | "en") => fieldReferences[lang].law.sections.find(({ id }) => id === "psychiatry");
  const da = section("da")?.paragraphs.join(" ");
  const en = section("en")?.paragraphs.join(" ");
  expect(da).toMatch(/Gule snarest muligt, senest efter 7 dage\. Røde inden for 24 timer/);
  expect(en).toMatch(/yellow forms as soon as possible, within 7 days; red forms within 24 hours/);
  expect(en).toContain("psychosis or an equivalent condition");
  expect(en).toContain("with immediate reception");
});

test("child safeguarding language includes prior abuse", () => {
  expect(fieldReferences.da.law.sections.find(({ id }) => id === "reporting")?.paragraphs[0]).toContain("har været udsat for overgreb");
  expect(fieldReferences.en.law.sections.find(({ id }) => id === "reporting")?.paragraphs[0]).toContain("has experienced abuse");
});
