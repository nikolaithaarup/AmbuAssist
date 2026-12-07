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
        // Keep the PWA VGAS shortcut on Home, not in the assessment submenu.
        const vgasCard = page.getByRole("button", { name: "VGAS / CRP", exact: true });
        await vgasCard.waitFor({ state: "visible" });
        assert.equal(await vgasCard.count(), 1);
        await vgasCard.click();
        await page.waitForURL(/\/tools\/assessment-tools\/bloodgas(?:[/?#]|$)/);
        await page.goto(origin + "/home");
        await page.getByRole("button", { name: /^(Vurderingsværktøjer|Assessment tools)$/i }).click();
        await page.waitForURL(/\/tools\/assessment-tools\/?(?:[?#].*)?$/);
        await page.getByRole("button", { name: /^(Adfærd & Geriatri|Behavioural & Geriatric)$/ }).waitFor({ state: "visible" });
        assert.equal(await vgasCard.count(), 0);

        await page.goto(origin + "/tools/assessment-tools/behavioural-geriatric");
        const cfsTab = page.getByRole("tab", { name: "CFS", exact: true });
        await cfsTab.click({ timeout: 30000 });
        assert.equal(await page.getByTestId("cfs-selection").count(), 0);
        const firstFrailtyLevel = page.getByTestId("cfs-level-1");
        const ninthFrailtyLevel = page.getByTestId("cfs-level-9");
        await firstFrailtyLevel.waitFor({ state: "visible" });
        await ninthFrailtyLevel.waitFor({ state: "visible" });
        const fifthFrailtyLevel = page.getByTestId("cfs-level-5");
        await fifthFrailtyLevel.click();
        await page.getByTestId("cfs-selection").waitFor({ state: "visible" });
        assert.equal(await fifthFrailtyLevel.getAttribute("aria-checked"), "true");
        await ninthFrailtyLevel.waitFor({ state: "visible" });
        await page.getByRole("tab", { name: "ABC-STAMP", exact: true }).click();
        const observationGuide = page.getByTestId("abcstamp-observation-guide");
        await observationGuide.getByTestId("abcstamp-cognition").waitFor({ state: "visible" });
        await observationGuide.getByTestId("abcstamp-affect").waitFor({ state: "visible" });
        assert.equal(await observationGuide.getByText(/\d\s*\/\s*[78]/).count(), 0);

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
