import { buildGpsConfirmationChoices, getConfidentGpsMunicipality } from "./gpsConfirmation";
import { STREET_SAMPLE } from "../../features/destination/data/byen";

const at = (street: string, number: string, city: string, municipalityCode?: string) => ({
  street, streetNumber: number, city, municipalityCode,
  formattedAddress: `${street} ${number}, ${city === "Taastrup" ? "2630" : "1621"} ${city}`,
  postalCode: city === "Taastrup" ? "2630" : "1621",
});

describe("GPS confirmation matches the clinical decision, not nearby house numbers", () => {
  test("five Taastrup addresses become one Høje-Taastrup municipality choice", () => {
    const choices = buildGpsConfirmationChoices(
      ["4T", "4", "6", "6T", "2"].map(n => at("Øtoftegårdsvej", n, "Taastrup", "0169")),
      STREET_SAMPLE,
    );
    expect(choices).toEqual([{
      kind: "municipality", key: "kommune:høje-taastrup",
      label: "Høje-Taastrup", kommune: "Høje-Taastrup",
    }]);
  });

  test("Holte candidates collapse to Rudersdal (Søllerød), with a distinct real municipal boundary", () => {
    const holte = (number: string, municipalityCode: string) => ({
      street: "Testvej", streetNumber: number, city: "Holte", municipalityCode,
      formattedAddress: `Testvej ${number}, 2840 Holte`, postalCode: "2840",
    });
    const nearby = ["1", "3", "5"].map((n) => holte(n, "0230"));
    expect(buildGpsConfirmationChoices(nearby, STREET_SAMPLE)).toMatchObject([
      { kind: "municipality", kommune: "Rudersdal (Søllerød)" },
    ]);
    expect(buildGpsConfirmationChoices([...nearby, holte("7", "0173")], STREET_SAMPLE)).toMatchObject([
      { kind: "municipality", kommune: "Rudersdal (Søllerød)" },
      { kind: "municipality", kommune: "Lyngby-Taarbæk" },
    ]);
  });

  test("a real regional boundary lists each DAR-verified municipality, not streets", () => {
    const choices = buildGpsConfirmationChoices([
      at("Testvej", "1", "Taastrup", "0169"),
      at("Testvej", "2", "Taastrup", "0167"),
    ], STREET_SAMPLE);
    expect(choices.map(x => x.kind)).toEqual(["municipality", "municipality"]);
    expect(choices.map(x => x.kind === "manual-municipality" ? undefined : x.label)).toEqual(["Høje-Taastrup", "Hvidovre"]);
  });

  test("city candidates keep the actual house numbers and suffixes", () => {
    const choices = buildGpsConfirmationChoices([
      at("Frederiksberg Allé", "13A", "København V"),
      at("Frederiksberg Allé", "15", "København V"),
    ], STREET_SAMPLE);
    expect(choices).toMatchObject([
      { kind: "address", label: "Frederiksberg Allé 13A, 1621 København V", candidateIndex: 0 },
      { kind: "address", label: "Frederiksberg Allé 15, 1621 København V", candidateIndex: 1 },
    ]);
  });

  test("nearby Byen streets are offered as distinct address choices", () => {
    const choices = buildGpsConfirmationChoices([
      at("Frederiksberg Allé", "13A", "København V"),
      at("Gammel Torv", "1", "København V"),
    ], STREET_SAMPLE);
    expect(choices).toHaveLength(2);
    expect(choices.map(x => x.kind)).toEqual(["address", "address"]);
    expect(choices.map(x => x.kind === "manual-municipality" ? undefined : x.label)).toEqual([
      "Frederiksberg Allé 13A, 1621 København V", "Gammel Torv 1, 1621 København V",
    ]);
  });

  test("an unknown municipality prompts for municipality instead of house number", () => {
    const choices = buildGpsConfirmationChoices([at("Øtoftegårdsvej", "4", "Taastrup")], STREET_SAMPLE);
    expect(choices).toMatchObject([{ kind: "manual-municipality" }]);
  });
});

describe("automatic regional GPS confirmation", () => {
  const close = [
    { ...at("Øtoftegårdsvej", "4", "Taastrup", "0169"), distanceMeters: 8 },
    { ...at("Øtoftegårdsvej", "6", "Taastrup", "0169"), distanceMeters: 12 },
  ];
  const context = { accuracy: 18, locationSource: "fresh" } as const;

  test("fresh, close, distinct addresses in one DAR municipality do not ask for a house number", () => {
    expect(getConfidentGpsMunicipality(close, STREET_SAMPLE, {}, context)).toBe("Høje-Taastrup");
  });

  test("never auto-selects at a municipal boundary or when city evidence is mixed in", () => {
    expect(getConfidentGpsMunicipality(
      [...close, { ...close[0], municipalityCode: "0167" }], STREET_SAMPLE, {}, context,
    )).toBeNull();
    expect(getConfidentGpsMunicipality(
      [...close, { ...at("Gammel Torv", "1", "København K", "0101"), distanceMeters: 10 }], STREET_SAMPLE, {}, context,
    )).toBeNull();
  });

  test("cached, imprecise, incomplete, duplicate, distant or unsupported results require confirmation", () => {
    for (const candidates of [
      close.slice(0, 1),
      [close[0], close[0]],
      close.map(candidate => ({ ...candidate, distanceMeters: 60 })),
      close.map(candidate => ({ ...candidate, distanceMeters: undefined })),
      close.map(candidate => ({ ...candidate, municipalityCode: undefined })),
      [...close, { ...close[0], municipalityCode: "0240" }],
    ]) {
      expect(getConfidentGpsMunicipality(candidates, STREET_SAMPLE, {}, context)).toBeNull();
    }
    expect(getConfidentGpsMunicipality(close, STREET_SAMPLE, {}, { ...context, accuracy: 49 })).toBeNull();
    expect(getConfidentGpsMunicipality(close, STREET_SAMPLE, {}, { ...context, locationSource: "cached" })).toBeNull();
  });
});
