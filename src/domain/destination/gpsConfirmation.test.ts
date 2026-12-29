import { buildGpsConfirmationChoices } from "./gpsConfirmation";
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
    expect(choices.map(x => x.kind)).toEqual(["address", "street"]);
    expect(choices.map(x => x.kind === "manual-municipality" ? undefined : x.label)).toEqual([
      "Frederiksberg Allé 13A, 1621 København V", "Gammel Torv · 1621 København V",
    ]);
  });

  test("ordinary streets collapse to one explicit street choice, even with no house number", () => {
    const choices = buildGpsConfirmationChoices(
      ["1", "3", ""].map(n => at("Gammel Torv", n, "København K", "0101")), STREET_SAMPLE,
    );
    expect(choices).toMatchObject([{ kind: "street", street: "Gammel Torv", candidateIndex: 0 }]);
    expect(choices[0]).not.toHaveProperty("houseNumber");
  });

  test("ordinary canonical aliases collapse but different municipalities do not", () => {
    const choices = buildGpsConfirmationChoices([
      at("Gammeltorv", "1", "København K", "0101"),
      at("Gammel Torv", "3", "København K", "0101"),
      at("Gammel Torv", "5", "København K", "0147"),
    ], STREET_SAMPLE, { "gammeltorv": "gammel torv" });
    expect(choices.map(x => x.kind)).toEqual(["street", "street"]);
  });

  test("conditional, garden and unknown candidates are never promoted to ordinary streets", () => {
    const choices = buildGpsConfirmationChoices([
      at("Jagtvej", "119", "København N", "0101"),
      at("Jagtvej", "120", "København N", "0101"),
      at("Haveforeningen 1907 Kongelundsvej", "12A", "København S", "0101"),
      at("Uopfundet testgade", "1", "København V", "0101"),
      at("Uopfundet testgade", "3", "København V", "0101"),
    ], STREET_SAMPLE);
    expect(choices.map(x => x.kind)).toEqual(["address", "address", "address", "unmapped-street"]);
  });

  test("even one district with any conditional rule cannot become street-only", () => {
    const choices = buildGpsConfirmationChoices([
      at("Testvej", "3", "København K", "0101"),
    ], [{ street: "Testvej", bydel: "Indre By", from: 1 }]);
    expect(choices[0].kind).toBe("address");
  });

  test("an unknown municipality prompts for municipality instead of house number", () => {
    const choices = buildGpsConfirmationChoices([at("Øtoftegårdsvej", "4", "Taastrup")], STREET_SAMPLE);
    expect(choices).toMatchObject([{ kind: "manual-municipality" }]);
  });
});

