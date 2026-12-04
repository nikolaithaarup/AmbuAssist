import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { chromium } from "playwright";

const root = resolve("dist");
const origin = "http://127.0.0.1:4173";
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf", ".wav": "audio/wav", ".webp": "image/webp" };
const server = createServer(async (req, res) => {
  try {
    const path = resolve(root, "." + decodeURIComponent(new URL(req.url, origin).pathname));
    if (path !== root && !path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    for (const candidate of [path, path + ".html", resolve(path, "index.html")]) {
      if (!(await stat(candidate).catch(() => null))?.isFile()) continue;
      res.writeHead(200, { "Content-Type": types[extname(candidate)] ?? "application/octet-stream" });
      res.end(await readFile(candidate)); return;
    }
    res.writeHead(404).end();
  } catch { res.writeHead(500).end(); }
});
async function assertVisibleInViewport(locator, viewport) {
  await locator.waitFor({ state: "visible", timeout: 30000 });
  const box = await locator.boundingBox();
  assert.ok(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1, JSON.stringify({ box, viewport }));
}
async function run() {
  await new Promise((ok, reject) => { server.once("error", reject); server.listen(4173, "127.0.0.1", ok); });
  const browser = await chromium.launch({ headless: true });
  try {
    for (const viewport of [{ width: 320, height: 640 }, { width: 430, height: 780 }, { width: 1280, height: 800 }]) {
      const context = await browser.newContext({ viewport, serviceWorkers: "block" });
      let portalDown = false;
      let logoutRequests = 0;
      await context.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.origin === origin) return route.continue();
        if (url.pathname === "/api/auth/ambuassist/device/logout") {
          const headers = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", "access-control-allow-headers": "accept,content-type", "access-control-allow-methods": "POST,OPTIONS" };
          if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
          logoutRequests++;
          return route.fulfill({ status: portalDown ? 503 : 204, headers });
        }
        if (url.pathname === "/api/auth/product-session") {
          const headers = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", "access-control-allow-headers": "accept,content-type", "access-control-allow-methods": "GET,OPTIONS" };
          if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
          return route.fulfill({ status: portalDown ? 503 : 200, headers, json: { user: { id: "local-browser-test", email: "fixture@example.test", emailVerified: true }, entitlements: { ambuassist: { granted: true } }, expiresAt: "2099-01-01T00:00:00.000Z" } });
        }
        return route.abort();
      });
      const page = await context.newPage();
      await page.goto(origin + "/home");
      const nav = page.getByTestId("ambu-bottom-navigation").filter({ visible: true });
      await assertVisibleInViewport(nav, viewport);
      await nav.getByRole("tab", { name: /Kontakt|Contact/ }).click();
      const contactNav = page.getByTestId("about-navigation-footer").getByTestId("ambu-bottom-navigation");
      await assertVisibleInViewport(contactNav, viewport);
      await contactNav.getByRole("tab", { name: /Indstillinger|Settings/ }).click();
      await page.waitForURL(/\/home/);
      await page.getByTestId("about-navigation-footer").waitFor({ state: "hidden" });
      await nav.getByRole("tab", { name: /Hjem|Home/ }).click();
      await assertVisibleInViewport(nav, viewport);
      if (viewport.width === 430) {
        // Browser-level visitation regression: actual exported UI, synthetic
        // GPS/DAR fixtures, and bundled fallback (no production account/data).
        await context.grantPermissions(["geolocation"], { origin });
        await context.setGeolocation({ latitude: 55.8, longitude: 12.45, accuracy: 10 });
        let geoFixture = [];
        await context.route(origin + "/api/destination-geocode", route =>
          route.fulfill({ status: 200, json: { addresses: geoFixture } }),
        );
        for (const fixture of [
          { street: "Testvej", numbers: ["1", "3"], city: "Holte", postcode: "2840", municipalityCode: "0230",
            choice: "destination-gps-choice-municipality-0", hospital: "Herlev Hospital (HEH)" },
          { street: "Vilhelm Thomsens Allé", numbers: ["50", "52"], city: "Valby", postcode: "2500", municipalityCode: "0101",
            choice: "destination-gps-choice-street-0", hospital: "Hvidovre Hospital (HVH)" },
          { street: "August Wimmers Vej", numbers: ["14", "16"], city: "Valby", postcode: "2500", municipalityCode: "0101",
            choice: "destination-gps-choice-street-0", hospital: "Hvidovre Hospital (HVH)" },
        ]) {
          geoFixture = fixture.numbers.map((number, i) => ({
            street: fixture.street, streetNumber: number, city: fixture.city,
            postalCode: fixture.postcode, municipalityCode: fixture.municipalityCode,
            formattedAddress: `${fixture.street} ${number}, ${fixture.postcode} ${fixture.city}`,
            distanceMeters: 5 + i,
          }));
          await page.goto(origin + "/tools/destination");
          const choice = page.getByTestId(fixture.choice);
          await choice.waitFor({ state: "visible", timeout: 30000 });
          assert.equal(await page.getByTestId("destination-result").count(), 0);
          await choice.click();
          const result = page.getByTestId("destination-result");
          await result.getByText(fixture.hospital, { exact: true }).waitFor({ state: "visible", timeout: 30000 });
        }
        // Synthetic local test only: no production account, backend or patient data.
        await page.goto(origin + "/tools/assessment-tools/cardiac-resus");
        await page.getByRole("button", { name: "Start", exact: true }).click({ timeout: 30000 });
        await page.getByRole("button", { name: "Afslut session", exact: true }).waitFor({ state: "visible" });
        portalDown = true;
        await page.reload();
        await page.getByRole("button", { name: "Afslut session", exact: true }).waitFor({ state: "visible", timeout: 30000 });
        await page.goto(origin + "/tools/assessment-tools/cardiac-resus");
        await page.getByRole("button", { name: "Fortsæt", exact: true }).waitFor({ state: "visible", timeout: 30000 });
      }
      if (viewport.width === 320) {
        await nav.getByRole("tab", { name: /Indstillinger|Settings/ }).click();
        const status = page.getByTestId("account-access-status");
        await status.getByText("Adgang bekræftet", { exact: true }).waitFor({ state: "visible" });
        portalDown = true;
        await page.getByRole("button", { name: "Kontrollér adgang", exact: true }).click();
        await page.getByText("Adgang kunne ikke kontrolleres online", { exact: true }).waitFor({ state: "visible" });
        await page.getByRole("button", { name: "Log ud", exact: true }).click();
        await page.getByRole("button", { name: "Bekræft log ud", exact: true }).click();
        await page.getByRole("button", { name: "Log ind i AmbuAssist", exact: true }).waitFor({ state: "visible" });
        await page.reload();
        await page.getByRole("button", { name: "Log ind i AmbuAssist", exact: true }).waitFor({ state: "visible" });
        assert.equal(await page.evaluate(() => localStorage.getItem("ambuassist:offline-access-v1")), null);
        assert.equal(await page.evaluate(() => localStorage.getItem("ambuassist:local-signout-v1")), "pending");
        portalDown = false;
        await page.evaluate(() => window.dispatchEvent(new Event("online")));
        await page.waitForFunction(() => localStorage.getItem("ambuassist:local-signout-v1") === "done");
        assert.ok(logoutRequests > 0);
        await page.reload();
        await page.getByRole("button", { name: "Log ind i AmbuAssist", exact: true }).waitFor({ state: "visible" });
      }
      await context.close();
    }
    console.log("Browser smoke tests passed.");
  } finally { await browser.close(); }
}
try { await run(); } finally { server.close(); }
