import assert from "node:assert/strict";

/** Synthetic local accounts and QR data, under the parent suite's network interception. */
export async function testArrestBrowser(page, origin, takePortalOffline) {
  const landing = origin + "/tools/assessment-tools/cardiac-resus";
  const button = (label, target = page) => target.getByRole("button", { name: label, exact: true });
  const visible = (locator) => locator.waitFor({ state: "visible", timeout: 15000 });
  const text = (label) => page.getByText(label, { exact: true }).filter({ visible: true });
  const resumeAndCheckMedication = async () => {
    await button("Genoptag hjertestop").click();
    // The outgoing summary also lists this event. Check only after the active
    // controls have mounted and the outgoing handover has left the screen.
    await page.waitForURL(landing + "/session");
    await visible(button("Registrér Adrenalin"));
    await text("Registreret varighed").waitFor({ state: "hidden" });
    // Inspect the entire log, so a duplicate or imported event cannot be
    // hidden by the three-entry recent history.
    await text("Vis alle").click();
    await visible(text("Rettet · medregnes ikke"));
    await visible(text("Stød afgivet · VF"));
    await visible(text("Adrenalin givet"));
    assert.equal(await text("Adrenalin givet").count(), 1);
  };
  const syntheticKeys = {
    "ambuassist.cardiac-resus.active.v1": "synthetic-legacy-active",
    "ambuassist.cardiac-resus.latest.v1": "synthetic-legacy-latest",
    "ambuassist.watch.last-simulation.v1": "synthetic-legacy-exercise",
  };
  await page.evaluate((keys) => {
    for (const [key, value] of Object.entries(keys)) localStorage.setItem(key, value);
  }, syntheticKeys);
  await page.goto(landing);
  await button("Start").click({ timeout: 30000 });
  await visible(button("Afslut session"));
  assert.equal(await page.getByTestId("tools-navigation-footer").filter({ visible: true }).count(), 0);
  assert.equal(await button("Registrér Note").count(), 0);
  const primary = await button("Registrér Adrenalin").boundingBox();
  const last = await button("Afslut session").boundingBox();
  const history = await text("Seneste hændelser").boundingBox();
  assert.ok(primary && last && history && primary.y < page.viewportSize().height && last.y < history.y);
  await button("Registrér Adrenalin").evaluate((el) => {
    el.click();
    el.click();
  });
  await visible(text("Adrenalin givet"));
  assert.equal(await text("Adrenalin givet").count(), 1);
  await button("Registrér Stød").click();
  await text("VF").click();
  await visible(text("Stød afgivet · VF"));
  await button("Back").click();
  await visible(button("Fortsæt"));

  const second = await page.context().newPage();
  try {
    await second.goto(landing);
    await button("Start", second).click();
    await visible(second.getByText(/Kan ikke starte sikkert/));
    assert.equal(await button("Fortsæt", second).count(), 0);
    assert.equal(await second.getByText("Adrenalin givet", { exact: true }).count(), 0);
    await page.bringToFront();
    await button("Fortsæt").click();
    await visible(text("Stød afgivet · VF"));
    await button("Ret seneste").click();
    await text("Markér som rettet").click();
    await visible(text("Adrenalin givet"));
    await button("Afslut session").click();
    await text("Afslut session").last().click();
    await visible(button("Genoptag hjertestop"));

    // A previous summary cannot take ownership back from a new active tab.
    await second.bringToFront();
    await button("Start", second).click();
    await visible(button("Afslut session", second));
    await page.bringToFront();
    await button("Genoptag hjertestop").click();
    await visible(page.getByText(/Kan ikke genoptage sikkert/));
    await visible(button("Afslut session", second));
    await second.bringToFront();
    await button("Back", second).click();
    await button("Ryd aktiv session", second).click();
    await button("Bekræft ryd session", second).click();
    await visible(button("Start", second));
    // Restore focus before closing the foreground WebKit target.
    await page.bringToFront();
  } finally {
    await second.close();
  }

  await resumeAndCheckMedication();
  await button("Afslut session").click();
  await text("Afslut session").last().click();
  await visible(button("Genoptag hjertestop"));
  await button("Tilbage til Hjertestop").click();
  await button("Scan QR-kode · øvelse").click();
  // Synthetic paste. No clipboard access, camera permission or real photograph.
  const qr = ["AAW4", "123456789abc", (1767268800).toString(36), "a", "4", "1", "1", "0a,2R,3X,4E"].join(":");
  await page.getByLabel("Indsæt øvelseskode").evaluate((input, value) => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: { getData: () => value } });
    input.dispatchEvent(event);
  }, qr);
  await button("Vis øvelsesoversigt").click();
  await visible(text("SIMULATION · Ur"));
  assert.ok(await text("Intet stød · PEA").count() > 0, "Watch-specific marker was not imported");
  assert.equal(await button("Genoptag hjertestop").count(), 0);
  await button("Tilbage til Hjertestop").click();
  await page.getByRole("link", { name: "Midlertidig oversigt" }).click();
  await resumeAndCheckMedication();
  assert.equal(await text("Intet stød · PEA").count(), 0);
  assert.deepEqual(
    await page.evaluate(
      (keys) => Object.fromEntries(Object.keys(keys).map((key) => [key, localStorage.getItem(key)])),
      syntheticKeys,
    ),
    syntheticKeys,
  );

  takePortalOffline();
  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  await visible(text("Ingen aktiv session"));
  await button("Tilbage til Hjertestop").click();
  await visible(button("Start"));
  assert.equal(await button("Fortsæt").count(), 0);
}
