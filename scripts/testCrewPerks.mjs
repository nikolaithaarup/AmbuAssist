import assert from "node:assert/strict";

// Exercise the same fictional thumbs in the presenter and the protected tool.
// Start and finish on Ballerup. Only the RH branch keeps a vote for the reload check.
export async function checkDemoFeedback(page) {
  const detail = page.getByTestId("perks-detail");
  const button = (name) => detail.getByRole("button", { name, exact: true });
  const feedback = detail.getByTestId("perk-offer-feedback");
  const up = button("Ja, rabatten virkede");
  const down = button("Nej, rabatten virkede ikke");
  const count = feedback.getByTestId("perk-positive-count");
  await feedback.getByText(/DEMO · Intet sendes/).waitFor();
  assert.equal(await count.innerText(), "0");
  for (const target of [up, down]) {
    const bounds = await target.boundingBox();
    assert.ok(bounds && bounds.width >= 44 && bounds.height >= 44, "Minimum feedback hit area");
  }
  await up.focus();
  await page.keyboard.press("Enter");
  assert.equal(await up.getAttribute("aria-pressed"), "true");
  assert.equal(await down.getAttribute("aria-pressed"), "false");
  assert.equal(await count.innerText(), "1");
  await down.click();
  assert.equal(await up.getAttribute("aria-pressed"), "false");
  assert.equal(await down.getAttribute("aria-pressed"), "true");
  assert.equal(await count.innerText(), "0");
  await feedback.getByText(/privat gennemgang/).waitFor();
  await down.click();
  assert.equal(await down.getAttribute("aria-pressed"), "false");
  await up.click();
  await button("Rigshospitalet").click();
  await detail.getByText(/Kom i uniform/).waitFor();
  await page.waitForURL((url) => url.searchParams.get("id") === "demo-branch-rh");
  assert.equal(await count.innerText(), "0");
  assert.equal(await up.getAttribute("aria-pressed"), "false");
  await down.click();
  await button("Ballerup").click();
  await detail.getByText(/Vis dit gyldige medarbejder-ID/).waitFor();
  await page.waitForURL((url) => url.searchParams.get("id") === "demo-branch-ballerup");
  assert.equal(await count.innerText(), "1");
  assert.equal(await up.getAttribute("aria-pressed"), "true");
  await up.click();
  assert.equal(await count.innerText(), "0");
  assert.equal(await up.getAttribute("aria-pressed"), "false");
  return count;
}

// Run against the same static export and local-only server as the navigation suite.
export async function checkCrewPerks(browser, origin) {
  for (const [width, height, gps] of [
    [320, 568, "denied"],
    [375, 667, "unavailable"],
    [390, 844, "granted"],
    [430, 780, "inaccurate"],
    [768, 1024, "granted"],
    [1440, 900, "granted"],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: width < 600,
      colorScheme: width === 390 || width === 768 ? "light" : "dark",
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });
    try {
      const requests = [];
      const errors = [];
      await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        requests.push(url.href + (route.request().postData() ?? ""));
        if (url.origin !== origin || (width === 375 && url.pathname.endsWith(".webp"))) return route.abort();
        return route.continue();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(7500);
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript((mode) => {
        window.positionRequests = 0;
        Object.defineProperty(navigator, "geolocation", {
          value:
            mode === "unavailable"
              ? undefined
              : {
                  getCurrentPosition(success, fail) {
                    window.positionRequests++;
                    if (mode === "denied") return fail({ code: 1 });
                    success({
                      coords: {
                        latitude: 55.6941234,
                        longitude: 12.5678912,
                        accuracy: mode === "inaccurate" ? 3500 : 35,
                      },
                    });
                  },
                  watchPosition() {
                    throw new Error("Unexpected location watcher");
                  },
                },
        });
      }, gps);
      const button = (name) => page.getByRole("button", { name, exact: true });
      const card = page.getByTestId("demo-kaffevagt");
      const search = page.getByLabel("Søg efter sted, adresse eller kategori");
      await page.goto(origin + "/crew-demo");
      await card.waitFor();
      assert.equal(await page.evaluate(() => window.positionRequests), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(
        await page
          .getByTestId("perks-list")
          .getByRole("button", { name: /^DEMO / })
          .count(),
        8,
      );
      assert.match(await card.innerText(), /Vis medarbejder-ID/);
      const next = await page.getByTestId("demo-pita").boundingBox();
      const first = await card.boundingBox();
      assert.ok(first && next);
      const list = await page.getByTestId("perks-list").boundingBox();
      assert.equal(first.y === next.y, list.width >= 720, "Only wide lists should use two columns");
      const category = button("Kategori, Alle kategorier");
      await category.press("Enter");
      await page.keyboard.press("Escape");
      assert.equal(await category.getAttribute("aria-expanded"), "false");
      assert.ok(await category.evaluate((node) => node === document.activeElement));
      await category.click();
      await button("Dürüm & kebab").click();
      await search.fill("durum avedoere");
      await page.getByTestId("demo-pita").waitFor();
      await search.fill("zzz-0");
      await page.getByText("Ingen steder matcher").waitFor();
      await button("Nulstil filtre").click();
      await button("Område, Alle områder").click();
      await button("Rigshospitalet").click();
      assert.match(await card.innerText(), /10 kr/);
      assert.match(await card.innerText(), /Kom i uniform/);
      assert.doesNotMatch(await card.innerText(), /medarbejder-ID/);
      assert.equal(await page.evaluate(() => window.positionRequests), 0);
      await card.focus();
      await page.keyboard.press("Enter");
      const detail = page.getByTestId("perks-detail");
      await detail.getByText(/Kom i uniform/).waitFor();
      await page.waitForURL((url) => url.searchParams.get("id") === "demo-branch-rh");
      await button("Ballerup").click();
      await detail.getByText(/Vis dit gyldige medarbejder-ID/).waitFor();
      await page.waitForURL((url) => url.searchParams.get("id") === "demo-branch-ballerup");
      assert.doesNotMatch(await detail.innerText(), /Kom i uniform/);
      assert.match(await detail.innerText(), /Kan ikke indløses/);
      const count = await checkDemoFeedback(page);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const terms = detail.getByTestId("collapsible-trigger");
      assert.equal(await terms.getAttribute("aria-expanded"), "false");
      await terms.click();
      assert.equal(await terms.getAttribute("aria-expanded"), "true");
      await detail.getByText(/Senest bekræftet/).waitFor();
      await terms.click();
      await button("Vis området på kort").click();
      await button("Apple Maps").waitFor();
      await button("QR-eksempel · DEMO").click();
      await detail.getByText(/INGEN GYLDIG RABAT/).waitFor();
      await button("Alle steder").click();
      await button("Område, Rigshospitalet").waitFor();
      await button("Nulstil filtre").click();
      await button("Nær mig").click();
      const message = {
        denied: /Ingen adgang/,
        unavailable: /ikke tilgængelig/,
        inaccurate: /for upræcis/,
        granted: /luftlinje/,
      }[gps];
      await page.getByText(message).waitFor();
      assert.equal(await page.evaluate(() => window.positionRequests), gps === "unavailable" ? 0 : 1);
      if (gps === "granted") {
        assert.match(await card.innerText(), /Rigshospitalet/);
        assert.match(await card.innerText(), /km/);
        await button("Nær mig").click();
        assert.doesNotMatch(await card.innerText(), /km/);
      }
      await search.fill("VagtstroegEt");
      assert.match(await card.innerText(), /Ballerup/);
      if (width === 375) assert.equal(await card.locator("img").count(), 0);
      await card.click();
      await detail.waitFor();
      await page.goBack();
      await search.waitFor();
      assert.equal(await search.inputValue(), "VagtstroegEt");
      await button("English").click();
      await page.getByText("Crew perks", { exact: true }).waitFor();
      await card.click();
      await button("Rigshospitalet").click();
      await page.waitForURL((url) => url.searchParams.get("id") === "demo-branch-rh");
      const englishDown = button("No, the discount did not work");
      await englishDown.waitFor();
      assert.equal(await englishDown.getAttribute("aria-pressed"), "true");
      const link = page.url();
      await page.reload();
      await detail.getByText(/Wear your uniform/).waitFor();
      assert.equal(await englishDown.getAttribute("aria-pressed"), "false");
      assert.equal(await count.innerText(), "0");
      assert.match(await detail.innerText(), /DKK 10 off filter coffee/);
      assert.doesNotMatch(await detail.innerText(), /employee ID/);
      assert.equal(await page.evaluate(() => window.positionRequests), 0);
      await button("All places").click();
      await page.getByText("Crew perks", { exact: true }).waitFor();
      const shared = await context.newPage();
      await shared.goto(link);
      await shared.getByTestId("perks-detail").getByText(/Wear your uniform/).waitFor({ timeout: 7500 });
      await shared.close();
      assert.deepEqual(errors, []);
      assert.deepEqual(
        requests.filter((value) => !value.startsWith(origin + "/")),
        [],
      );
      assert.doesNotMatch(requests.join(" "), /55\.6941234|12\.5678912|VagtstroegEt/i);
      const storage = await page.evaluate(() => [localStorage.length, sessionStorage.length]);
      assert.deepEqual(storage, [0, 0]);
      console.log("Crew perks", width, height, gps, "OK");
    } finally {
      await context.close();
    }
  }
}
