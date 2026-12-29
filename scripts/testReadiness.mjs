import assert from "node:assert/strict";
import { checkDemoFeedback } from "./testCrewPerks.mjs";

// Also run against normal authenticated builds, which must keep verified
// clinical routes callable. No test ever triggers a telephone action.
export async function checkReceivingSite(page, review = false) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const result = page.getByTestId("destination-result");
  const input = page.getByLabel("Adresse eller kommune", { exact: true });
  if (!await input.isVisible()) await page.getByTestId("destination-manual-address-toggle").click();
  const department = async (label) => {
    await page.getByTestId("destination-department-toggle").press("Enter");
    await button(label).press("Enter");
  };
  const verifyNormal = async () => {
    await result.getByText(/Hvidovre Hospital/).first().waitFor();
    const call = result.getByRole("button", { name: review ? "Opkald deaktiveret i test" : "Ring op", exact: true });
    await call.waitFor();
    assert.equal(await call.isDisabled(), review);
  };
  await input.fill("Hvidovre");
  await verifyNormal();
  await department("Neurologi");
  const warning = page.getByTestId("destination-source-warning");
  await warning.getByText("Modtagested ikke bekræftet").waitFor();
  assert.equal(await warning.getAttribute("role"), "alert");
  await warning.scrollIntoViewIfNeeded();
  assert.doesNotMatch(await page.locator("body").innerText(), /Glostrup Hospital|Hvidovre Hospital/);
  for (const id of ["result", "phone-type", "phone-call", "manual-hospital-toggle"]) {
    assert.equal(await page.getByTestId("destination-" + id).count(), 0, id);
  }
  await department("Skadestue");
  await verifyNormal();
  assert.equal(await warning.count(), 0);
  await input.fill("Jagtvej 119, 4000 Roskilde");
  await page.getByText(/Adressen kan ikke bekræftes/).first().waitFor();
  assert.equal(await result.count(), 0);
  assert.equal(await page.getByTestId("destination-phone-call").count(), 0);
}

// Intercept every request before DNS. Only the local export is served, even
// when testing the exact HTTPS hostname check on a deployment build.
export async function checkReadiness(browser, local, host) {
  const origin = "https://" + host;
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1440, 900]]) {
    const context = await browser.newContext({
      viewport: { width, height }, hasTouch: width < 600, serviceWorkers: "block",
      colorScheme: width === 390 || width === 768 ? "light" : "dark", reducedMotion: "reduce",
    });
    try {
      let marker = "ok";
      const unexpected = [];
      await context.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (![origin, "https://wrong.example.test"].includes(url.origin) ||
            url.pathname.startsWith("/api/") || route.request().method() !== "GET") {
          unexpected.push(url.pathname);
          return route.abort();
        }
        if (url.pathname === "/version.json") {
          if (marker === "expired") return route.fulfill({ status: 403, json: {} });
          if (marker === "stale") return route.fulfill({ json: { buildId: "stale" } });
          if (marker === "signin") return route.fulfill({ status: 200, contentType: "text/html", body: "SSO" });
        }
        const response = await context.request.get(local + url.pathname + url.search);
        await route.fulfill({ response });
        await response.dispose();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on("pageerror", (e) => unexpected.push(e.message));
      await page.clock.install();
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "geolocation", { value: {
          getCurrentPosition() { window.requestedGps = true; },
        } });
      });
      const button = (name) => page.getByRole("button", { name, exact: true });
      const start = button("Start test");
      const launch = async (path) => {
        await page.goto(origin + path);
        await start.waitFor();
        if (width === 390) {
          await page.evaluate(() => document.documentElement.style.setProperty("--ambu-safe-bottom", "34px"));
        }
        assert.equal(await page.getByTestId("perks-detail").count(), 0);
        assert.equal(await page.getByText(/Prøv Mandskabsfordele · DEMO/).count(), 0);
        await start.press("Enter");
      };
      await launch("/tools/crew-perk?id=demo-branch-ballerup");
      await page.getByTestId("perks-detail").waitFor();
      if (width === 390) {
        const nav = await page.getByTestId("ambu-bottom-navigation").boundingBox();
        assert.ok(nav && Math.abs(height - nav.y - nav.height - 34) < 2);
      }
      await checkDemoFeedback(page);
      await button("Ja, rabatten virkede").click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.getByTestId("ambu-bottom-navigation").getByRole("tab", { name: "Indstillinger" }).click();
      await page.getByTestId("account-access-status").getByText(/Midlertidig test/).waitFor();
      await button("Log ud").click();
      await button("Bekræft log ud").click();
      await start.waitFor();
      await start.click();
      await page.getByTestId("ambu-bottom-navigation").getByRole("tab", { name: "Hjem" }).click();
      await page.getByTestId("home-tool-search").fill("kaffe");
      await page.getByRole("button", { name: /^Mandskabsfordele/ }).press("Enter");
      await page.getByTestId("demo-kaffevagt").click();
      const count = page.getByTestId("perk-positive-count");
      await count.waitFor();
      assert.equal(await count.innerText(), "0");
      await launch("/tools/destination");
      await page.getByTestId("destination-review-location-note").waitFor();
      await checkReceivingSite(page, true);
      assert.equal(await page.evaluate(() => window.requestedGps), undefined);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.clock.fastForward(31 * 60 * 1000);
      await start.waitFor();
      assert.equal(await page.getByTestId("destination-review-location-note").count(), 0);
      if (width === 390) {
        await launch("/tools/crew-perks");
        await page.getByTestId("perks-list").waitFor();
        await context.setOffline(true);
        await start.waitFor();
        assert.equal(await page.getByTestId("perks-list").count(), 0);
        await context.setOffline(false);
        await launch("/tools/support-numbers");
        await button("Tilbage til forsiden").click();
        await page.getByTestId("home-tool-search").waitFor();
        marker = "expired";
        await page.clock.fastForward(61_000);
        await start.waitFor();
        for (marker of ["expired", "stale", "signin"]) {
          await launch("/tools/crew-perks");
          await page.getByText(/kontrollér din Vercel-adgang/).waitFor();
          assert.equal(await page.getByTestId("perks-list").count(), 0);
        }
        marker = "ok";
        await page.goto("https://wrong.example.test/tools/crew-perks?review=1");
        await start.click();
        await page.getByText(/kontrollér din Vercel-adgang/).waitFor();
        assert.equal(await page.getByTestId("perks-list").count(), 0);
      }
      assert.equal(await page.evaluate(() => localStorage.getItem("ambuassist:offline-access-v1")), null);
      assert.deepEqual(unexpected, []);
      console.log("Protected review passed at", width);
    } finally {
      // Wait for intercepted asset responses to finish before disposing of
      // their request context, even when the last screen loaded very quickly.
      await context.unrouteAll({ behavior: "wait" });
      await context.close();
    }
  }
}
