import { readFileSync } from "fs";
import { join } from "path";

describe("VGAS safety wording", () => {
  const presentation = readFileSync(join(__dirname, "BloodGasPresentation.tsx"), "utf8");
  const prelaunch = readFileSync(join(__dirname, "PrelaunchGate.tsx"), "utf8");
  const home = readFileSync(join(__dirname, "../../../app/tools/assessment-tools/bloodgas/index.tsx"), "utf8");
  const infection = readFileSync(join(__dirname, "../../../app/tools/assessment-tools/bloodgas/infection.tsx"), "utf8");
  const strings = readFileSync(join(__dirname, "../../i18n/strings.ts"), "utf8");

  test("keeps validation and venous pO2 limitations concise and accessible", () => {
    expect(prelaunch).toContain("ikke klinisk valideret");
    expect(presentation).toContain("Venøs pO₂ kan ikke fastslå arteriel iltning");
  });

  test("does not introduce an arterial/sample selector", () => {
    const patterns = readFileSync(join(__dirname, "../../../app/tools/assessment-tools/bloodgas/patterns.tsx"), "utf8");
    expect(patterns).not.toMatch(/AGAS|arteriel|arterial|sample.?type/i);
  });

  test("states that CRP cannot determine treatment need", () => {
    expect(infection).toContain('export { default } from "./patterns"');
    const workspace = readFileSync(join(__dirname, "../../../app/tools/assessment-tools/bloodgas/patterns.tsx"), "utf8");
    expect(workspace).toContain("CRP alene afgør ikke infektionstype eller behandling");
    expect(workspace).toContain("vgas-interpretation-containment");
    expect(workspace).not.toContain("findInfectionPatterns");
    expect(workspace).not.toContain("interpretAcidBase");
    expect(workspace).not.toContain("findBloodGasPatterns");
  });

  test("keeps the VGAS home compact and removes duplicate development/status panels", () => {
    expect(home).toContain('export { default } from "./patterns"');
    expect(home).not.toContain("NavigationCard");
    expect(home).not.toContain("BloodGasProvenance");
    expect(home).not.toContain("Under udvikling");
    expect(prelaunch).not.toContain("Under udvikling");
  });

  test("avoids strong diagnostic abbreviations in Danish pattern output", () => {
    const danish = strings.slice(strings.indexOf("export const da"));
    expect(danish).not.toContain("Muligt DKA-mønster");
    expect(danish).not.toContain("Muligt HHS-mønster");
  });
});

 test("scanned test samples cannot invoke clinical assessment and are cleared on exit", () => {
  const screen = readFileSync(join(__dirname, "../../../app/tools/assessment-tools/bloodgas/patterns.tsx"), "utf8");
  expect(screen).toContain("if (reviewPending || scanTest) return;");
  expect(screen).toContain("submitted && !reviewPending && !scanTest");
  expect(screen).toContain("applyConfirmedScan(makeEmptyBloodGasFormValues(), confirmed)");
  expect(screen).toContain("setForm(makeEmptyBloodGasFormValues()); setScanTest(false)");
});

 test("scan starts directly on photo selection with no crop or per-value checkboxes", () => {
  const scanner = readFileSync(join(__dirname, "VgasScanner.web.tsx"), "utf8");
  expect(scanner).toContain("void scan(f)");
  expect(scanner).toContain("cameraRef.current?.click()");
  expect(scanner).toContain("Bekræft værdier");
  expect(scanner).not.toContain('type="checkbox"');
  expect(scanner).not.toContain("setCrop");
});
