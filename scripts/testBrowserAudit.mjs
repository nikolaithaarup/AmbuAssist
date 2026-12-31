import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { chromium } from "playwright";
import { checkReleasedPerks, checkSignedOutPerks } from "./testReleasedPerks.mjs";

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
async function checkWatchQr(browser) {
  const fixtures = [
    { width: 176, height: 190, visibleHeight: 128 },
    { width: 208, height: 220, visibleHeight: 154 },
    { width: 224, height: 260, visibleHeight: 210 },
    { width: 192, height: 192, visibleHeight: 192, round: true },
  ];
  for (const { width, height, visibleHeight, round } of fixtures) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
    try {
      await context.addInitScript(({ width, visibleHeight }) => {
        // Model watch chrome consuming space without a matching layout viewport resize.
        const view = new EventTarget();
        Object.assign(view, { width, height: visibleHeight });
        Object.defineProperty(window, "visualViewport", { configurable: true, value: view });
        localStorage.setItem("ambuassist.watch.demo.v2", JSON.stringify({
          id: "0123456789ab", start: 1735689600, end: 145,
          events: Array.from({ length: 11 }, (_, i) => [i * 12, i % 2 ? "a" : "c"]),
        }));
      }, { width, visibleHeight });
      const page = await context.newPage();
      await page.goto(origin + "/watch" + (round ? "?shape=round" : ""));
      await page.addScriptTag({ path: resolve("src/vendor/jsQR.js") });
      await page.locator("#previous-qr").click();
      await page.locator("#export-ambu").click();
      const svg = page.locator("#qr svg");
      const check = async (viewportHeight, mode) => {
        await assertVisibleInViewport(svg, { width, height: viewportHeight });
        const bounds = await svg.boundingBox();
        assert.ok(bounds && Math.abs(bounds.width - bounds.height) < 1 && bounds.width >= (mode === "ppj" ? 65 : 90), JSON.stringify(bounds));
        if (round) {
          const corner = Math.hypot(Math.abs(bounds.x - width / 2), Math.abs(bounds.y - viewportHeight / 2));
          assert.ok(corner < width / 2, "QR corner must fit within the round display");
        }
        const png = await svg.screenshot();
        const decoded = await page.evaluate(async (data) => {
          const image = new Image();
          image.src = "data:image/png;base64," + data;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(image, 0, 0);
          const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
          return window.jsQR(pixels.data, canvas.width, canvas.height)?.data;
        }, png.toString("base64"));
        assert.equal(decoded, await page.locator("#raw").inputValue(), `Rendered ${mode || "AmbuAssist"} QR must match the export at ${width} × ${viewportHeight}`);
      };
      await check(visibleHeight);
      const first = await page.locator("#raw").inputValue();
      await page.locator("#next").click();
      assert.notEqual(await page.locator("#raw").inputValue(), first);
      await check(visibleHeight);
      if (!round) {
        const before = (await svg.boundingBox()).width;
        const smaller = visibleHeight - 14;
        await page.evaluate((h) => {
          window.visualViewport.height = h;
          window.visualViewport.dispatchEvent(new Event("resize"));
          window.scrollTo(0, 0);
        }, smaller);
        assert.ok((await svg.boundingBox()).width < before, "QR shrinks with the visible viewport");
        await check(smaller);
      }
      await page.locator("#export-back").click();
      await page.locator("#export-ppj").click();
      await check(round ? visibleHeight : visibleHeight - 14, "ppj");
    } finally { await context.close(); }
  }
}

async function run() {
  await new Promise((ok, reject) => { server.once("error", reject); server.listen(4173, "127.0.0.1", ok); });
  const browser = await chromium.launch({ headless: true });
  try {
    await checkSignedOutPerks(browser, origin);
    await checkWatchQr(browser);
    for (const viewport of [{ width: 320, height: 640 }, { width: 430, height: 780 }, { width: 1280, height: 800 }]) {
      const context = await browser.newContext({ viewport, serviceWorkers: "block" });
      let portalDown = false;
      let logoutRequests = 0;
      let feedbackRequests = 0;
      // Synthetic GPS/address candidates only; never use a patient address.
      let destinationAddresses = [];
      const makeAddress = (street, streetNumber, postalCode, city, distanceMeters = 5) => ({
        street, streetNumber, postalCode, city, municipalityCode: "0101",
        formattedAddress: `${street} ${streetNumber}, ${postalCode} ${city}`, distanceMeters,
      });
      await context.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.includes("offer-feedback")) { feedbackRequests++; return route.abort(); }
        if (url.origin === origin && url.pathname === "/api/destination-geocode") {
          return route.fulfill({ json: { addresses: destinationAddresses } });
        }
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
      // Footer must hug the actual viewport bottom, leaving only the device safe area.
      const assertDocked = async (gap = 4) => {
        await nav.waitFor({state:"visible"});
        await page.waitForFunction(expected => {
          const bar = [...document.querySelectorAll('[data-testid="ambu-bottom-navigation"]')].find(el => el.getBoundingClientRect().height > 0 && el.getBoundingClientRect().width > 0);
          if (!bar) return false;
          const viewportBottom = window.innerHeight;
          const actualGap = viewportBottom - bar.getBoundingClientRect().bottom;
          const bounds = bar.getBoundingClientRect();
          const shell = bar.closest('[data-testid="ambu-bottom-bar-shell"]');
          const homeScroll = [...document.querySelectorAll('[data-testid="home-scroll"]')].find(el => el.getBoundingClientRect().height > 0);
          const tabs = [...bar.querySelectorAll('[role="tab"]')];
          return Math.abs(actualGap - expected) <= 2 && bounds.height <= 50 &&
            !!shell && bounds.top - shell.getBoundingClientRect().top <= 2 &&
            tabs.length === 4 && tabs.every(tab => tab.getBoundingClientRect().height >= 43.5) &&
            (!homeScroll || bounds.top - homeScroll.getBoundingClientRect().bottom >= -1 && bounds.top - homeScroll.getBoundingClientRect().bottom <= 3);
        }, gap);
        await assertVisibleInViewport(nav, {width:page.viewportSize().width,height:page.viewportSize().height});
      };
      await assertDocked();
      await checkReleasedPerks(page, origin, nav, assertDocked);
      assert.equal(feedbackRequests, 0, "Released perks must not contact a feedback backend");
      // Emulate an iPhone home-indicator inset without requiring a physical iOS device.
      await page.evaluate(() => document.documentElement.style.setProperty("--ambu-safe-bottom","34px"));
      await assertDocked(34);
      await page.evaluate(() => document.documentElement.style.removeProperty("--ambu-safe-bottom"));
      await assertDocked();
      if (viewport.width === 430) {
        await page.setViewportSize({width:430,height:700});
        await assertDocked();
        await page.setViewportSize(viewport);
        await assertDocked();
      }
      await nav.getByRole("tab", { name: /Kontakt|Contact/ }).click();
      const toolFooter = page.getByTestId("tools-navigation-footer").filter({visible:true});
      const contactNav = toolFooter.getByTestId("ambu-bottom-navigation");
      await assertVisibleInViewport(contactNav, viewport);
      await assertDocked();
      await contactNav.getByRole("tab", { name: /Indstillinger|Settings/ }).click();
      await page.waitForURL(/\/home/);
      await toolFooter.waitFor({ state: "hidden" });
      await nav.getByRole("tab", { name: /Hjem|Home/ }).click();
      await assertVisibleInViewport(nav, viewport);
      // Every normal tool shares the same footer; it stays outside the scrolling content.
      await page.goto(origin + "/tools/assessment-tools");
      await assertVisibleInViewport(toolFooter,viewport);
      await assertDocked();
      await page.evaluate(() => document.documentElement.style.setProperty("--ambu-safe-bottom","34px"));
      await assertDocked(34);
      await page.evaluate(() => document.documentElement.style.removeProperty("--ambu-safe-bottom"));
      await assertDocked();
      assert.equal(await nav.count(),1,"Exactly one visible navigation bar");
      assert.equal(await page.getByText("Vurderingsværktøjer",{exact:true}).count(),1);
      const groupCounts = {trauma:2,clinical:5,reference:2};
      for (const [id,count] of Object.entries(groupCounts)) {
        const group = page.getByTestId("assessment-group-"+id);
        assert.equal(await group.getByRole("button").count(),count);
      }
      const menuScroll = page.getByTestId("assessment-menu-scroll");
      const footerBox = await toolFooter.boundingBox();
      const menuBox = await menuScroll.boundingBox();
      assert.ok(menuBox.y + menuBox.height <= footerBox.y + 1,"Footer must not cover scroll content");
      await page.getByRole("button",{name:"Lovgivning",exact:true}).scrollIntoViewIfNeeded();
      await assertVisibleInViewport(toolFooter,viewport);
      await page.getByRole("button",{name:"Lovgivning",exact:true}).click();
      await page.waitForURL(/assessment-tools\/lovgivning$/);
      await assertVisibleInViewport(toolFooter,viewport);
      await toolFooter.getByRole("tab",{name:"Favoritter",exact:true}).click();
      await page.waitForURL(/\/home/);
      await page.getByTestId("home-section-header").getByText("Favoritter",{exact:true}).waitFor({state:"visible"});
      assert.equal(await page.getByTestId("home-tool-search").count(),0,"Favourites tab must show its content rather than Home search");
      await nav.getByRole("tab",{name:"Hjem",exact:true}).click();
      if (viewport.width === 320) {
        await page.goto(origin + "/tools/assessment-tools");
        await page.getByText("Radiobrug", { exact: true }).click({ timeout: 30000 });
        await page.waitForURL(/assessment-tools\/radio$/);
        const amk = page.getByRole("button", { name: "AMK", exact: true });
        const amkPanel = page.getByTestId("field-reference-panel-amk");
        await assertVisibleInViewport(amk, viewport);
        await amk.click();
        await amkPanel.getByText("AMK 01–20: Groups → 88XX → Select.", { exact: true }).waitFor({ state: "visible" });
        await amkPanel.getByText("AMK 06: Groups → 8806 → Select.", { exact: true }).waitFor({ state: "visible" });
        await amkPanel.getByText("AMK 00: AMK Lima.", { exact: true }).waitFor({ state: "visible" });
        const incidentToggle = page.getByRole("button", { name: "Fremkørsel · Første ambulance", exact: true });
        const incidentPanel = page.getByTestId("field-reference-panel-incident");
        assert.equal(await incidentToggle.getAttribute("aria-expanded"), "false");
        await incidentToggle.click();
        assert.equal(await amkPanel.count(), 0);
        await incidentPanel.getByText("Håndradio 1: SKS XXX ISL. Håndradio 2: SKS XXX SUND.", { exact: true }).waitFor({ state: "visible" });
        await incidentPanel.getByText(/Vognradio: AMK/).waitFor({ state: "visible" });
        await incidentPanel.getByRole("link", { name: /SINE-håndbogen/ }).waitFor({ state: "visible" });
        assert.equal(await incidentToggle.getAttribute("aria-expanded"), "true");
        await page.getByTestId("field-reference-toggle-on-scene").click();
        assert.equal(await incidentPanel.count(), 0);
        const scenePanel = page.getByTestId("field-reference-panel-on-scene");
        await scenePanel.getByText("På stedet: tildelt SKS SUND.", { exact: true }).waitFor({ state: "visible" });
        await scenePanel.getByText(/den meldte opmarchgruppe/).waitFor({ state: "visible" });
        await page.getByRole("button", { name: "Politieskorte", exact: true }).click();
        assert.equal(await scenePanel.count(), 0);
        const escortPanel = page.getByTestId("field-reference-panel-assistance");
        await escortPanel.getByText("Groups → vælg den meldte eskortetalegruppe (ASS SKS / SKS ISL) → Select.", { exact: true }).waitFor({ state: "visible" });
        assert.equal(await escortPanel.getByText(/netskitsen viser|fast kanal/i).count(), 0);

        await page.goto(origin + "/tools/assessment-tools");
        await page.getByText("Lovgivning", { exact: true }).click({ timeout: 30000 });
        await page.waitForURL(/assessment-tools\/lovgivning$/);
        const emergency = page.getByTestId("field-reference-toggle-emergency");
        await assertVisibleInViewport(emergency, viewport);
        await emergency.focus();
        await page.keyboard.press("Enter");
        const emergencyPanel = page.getByTestId("field-reference-panel-emergency");
        await emergencyPanel.getByText(/ikke hjemmel til at tilsidesætte/).waitFor({ state: "visible" });
        const reporting = page.getByTestId("field-reference-toggle-reporting");
        await reporting.click();
        assert.equal(await emergencyPanel.count(), 0);
        const reportingPanel = page.getByTestId("field-reference-panel-reporting");
        await reportingPanel.getByText(/GPS er ikke nok/).waitFor({ state: "visible" });
        await reportingPanel.getByRole("link", { name: /Vælg kommune/ }).waitFor({ state: "visible" });
        await reporting.click();
        assert.equal(await reportingPanel.count(), 0);
        await page.getByRole("button", { name: "Nødret · § 14", exact: true }).click();
        await page.getByTestId("field-reference-panel-necessity").getByText(/låst dør/).waitFor({ state: "visible" });
        await page.getByRole("button", { name: "Nødværge · § 13", exact: true }).click();
        await page.getByTestId("field-reference-panel-self-defence").getByText(/uretmæssigt angreb/).waitFor({ state: "visible" });

        // The account checks below start from Home as before.
        await page.goto(origin + "/home");
        await assertVisibleInViewport(nav, viewport);
      }
      if (viewport.width <= 430) {
        // Compact burn screen: both maps should fit at their initial scroll position.
        await page.goto(origin + "/tools/brandsaar");
        const header = page.getByTestId("burn-compact-header");
        await header.waitFor({state:"visible"});
        assert.ok((await header.boundingBox()).height <= 140, "Compact header should fit within 140 CSS px");
        assert.equal(await page.getByText("Brandsår",{exact:true}).count(),1);
        await assertVisibleInViewport(page.getByTestId("burn-art-adult"),viewport);
        await assertVisibleInViewport(toolFooter,viewport);
        await assertDocked();
        const bodyBox=await page.getByTestId("burn-art-adult").boundingBox();
        const navBox=await toolFooter.boundingBox();
        assert.ok(bodyBox.y + bodyBox.height <= navBox.y + 1,"Burn map must not be obscured by footer");
        assert.equal(await page.getByTestId("burn-perineum-shortcut").count(),0);
        const perineum = page.getByTestId("burn-map-perineum");
        const hit = await perineum.boundingBox();
        assert.ok(hit && hit.width >= 43 && hit.height >= 43,"Single perineum target is large enough");
        await perineum.click();
        await page.getByTestId("burn-fraction-1").click();
        await page.waitForFunction(()=>document.querySelector('[data-testid="burn-total"]')?.textContent?.trim()==="1%");
        await page.goto(origin + "/tools/brandsaar");
        // Use the exact fractional values reported on mobile: no clipped digits or percent signs.
        const assertFullValue = async (id, expected, maxHeight) => {
          const value = page.getByTestId(id);
          await value.waitFor({state:"visible"});
          assert.equal((await value.textContent()).trim(),expected);
          const metrics = await value.evaluate(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const text = range.getBoundingClientRect(), box = el.getBoundingClientRect(), parent = el.parentElement.getBoundingClientRect();
            return {textWidth:text.width,textHeight:text.height,boxHeight:box.height,parentWidth:parent.width,overflow:getComputedStyle(el).textOverflow};
          });
          assert.ok(metrics.textWidth <= metrics.parentWidth + 1 && metrics.boxHeight <= maxHeight && metrics.overflow !== "ellipsis", JSON.stringify({id,expected,metrics,viewport}));
        };
        await page.getByTestId("burn-map-torso").click();
        await page.getByTestId("burn-front-0.75").click();
        await page.getByTestId("burn-back-0.75").click();
        await page.getByTestId("burn-region-done").click();
        await page.getByTestId("burn-map-leftLeg").click();
        await page.getByTestId("burn-front-1").click();
        await page.getByTestId("burn-back-0.25").click();
        await page.getByTestId("burn-region-done").click();
        await assertFullValue("burn-total","38,25%",30);
        await assertFullValue("burn-label-leftLeg","V 11,25%",20);
        await page.getByTestId("burn-map-rightLeg").click();
        await page.getByTestId("burn-front-1").click();
        await page.getByTestId("burn-back-0.25").click();
        await page.getByTestId("burn-region-done").click();
        await assertFullValue("burn-label-rightLeg","H 11,25%",20);
        const rightLabel = await page.getByTestId("burn-label-rightLeg").boundingBox();
        const leftLabel = await page.getByTestId("burn-label-leftLeg").boundingBox();
        assert.ok(rightLabel.x + rightLabel.width <= leftLabel.x, "Leg values must not overlap");
        await page.getByTestId("burn-mode-list").click();
        await page.getByTestId("burn-list-leftLeg").waitFor({state:"visible"});
        await page.getByTestId("burn-mode-manual").click();
        await page.getByTestId("burn-manual").fill("99,99");
        await assertFullValue("burn-total","99,99%",30);
        await page.getByTestId("burn-mode-map").click();
        await assertFullValue("burn-total","49,5%",30);
        await page.goto(origin + "/tools/brandsaar");
        await page.getByTestId("burn-child").click();
        await assertVisibleInViewport(page.getByTestId("burn-art-child"),viewport);
        assert.equal(await page.getByTestId("burn-map-perineum").count(),0);
        await page.goto(origin + "/home");
        await assertVisibleInViewport(nav,viewport);
      }
      if (viewport.width <= 430) {
        // GPS routing geography only: synthetic candidates and mocked backend.
        await context.grantPermissions(["geolocation"], { origin });
        await context.setGeolocation({ latitude: 55.67, longitude: 12.52, accuracy: 10 });
        destinationAddresses = ["1", "3", "5"].map((n, i) => makeAddress("Gammel Torv", n, "1457", "København K", i+5));
        await page.goto(origin + "/tools/destination");
        const candidates = page.getByTestId("destination-gps-confirmation");
        const result = page.getByTestId("destination-result");
        const ordinary = candidates.getByTestId("destination-gps-choice-street-0");
        await ordinary.waitFor({ state: "visible", timeout: 30000 });
        assert.equal(await candidates.getByTestId(/^destination-gps-choice-/).count(), 1);
        assert.equal(await result.isVisible(), false);
        await ordinary.click();
        await result.waitFor({ state: "visible" });
        await page.getByText("Gammel Torv · Indre by", { exact: true }).waitFor();
        destinationAddresses = ["1", "3"].map(n => makeAddress("Uopfundet testgade", n, "1457", "København K"));
        await page.reload();
        const unknown = candidates.getByTestId("destination-gps-choice-unmapped-street-0");
        await unknown.waitFor({ state: "visible", timeout: 30000 });
        assert.equal(await candidates.getByTestId(/^destination-gps-choice-/).count(), 1);
        await unknown.click();
        assert.equal(await result.isVisible(), false);
        await page.getByText(/Vejen findes ikke i den officielle visitationstabel/).first().waitFor();
        destinationAddresses = [makeAddress("Jagtvej", "119", "2200", "København N"), makeAddress("Jagtvej", "120", "2200", "København N")];
        await page.reload();
        await candidates.getByTestId("destination-gps-choice-address-0").waitFor({state:"visible",timeout:30000});
        assert.equal(await candidates.getByTestId(/^destination-gps-choice-address-/).count(), 2);
        assert.equal(await result.isVisible(), false);
        await candidates.getByTestId("destination-gps-choice-address-0").click();
        await result.waitFor({state:"visible"});
        destinationAddresses = [makeAddress("Jagtvej", "", "2200", "København N")];
        await page.reload();
        await candidates.getByTestId("destination-gps-choice-address-0").waitFor({state:"visible",timeout:30000});
        await candidates.getByTestId("destination-gps-choice-address-0").click();
        await page.getByTestId("destination-gps-street-details").waitFor({state:"visible"});
        assert.equal(await result.isVisible(), false);
        destinationAddresses = [
          { ...makeAddress("Testvej", "1", "2630", "Taastrup"), municipalityCode: "0169" },
          { ...makeAddress("Testvej", "3", "2650", "Hvidovre"), municipalityCode: "0167" },
        ];
        await page.reload();
        await candidates.getByTestId("destination-gps-choice-municipality-0").waitFor({state:"visible",timeout:30000});
        assert.equal(await candidates.getByTestId(/^destination-gps-choice-municipality-/).count(), 2);
        assert.equal(await result.isVisible(), false);
        await page.goto(origin + "/home");
      }
      if (viewport.width === 430) {
        // Reproduced NEWS2 and invalid-weight bugs against actual exported UI.
        await page.goto(origin + "/tools/assessment-tools/news2");
        await page.getByText(/NEWS2: —/).waitFor({state:"visible"});
        for (const [label,value] of [["Resp. frekvens (RF)","16"],["SpO₂","93"],["Systolisk BT","120"],["Puls","80"],["Temperatur","37"]]) {
          await page.getByLabel(label,{exact:true}).fill(value);
        }
        await page.getByRole("button",{name:"Skala 2",exact:true}).click();
        await page.getByRole("button",{name:"Nej",exact:true}).click();
        await page.getByRole("button",{name:"A",exact:true}).click();
        await page.getByText(/NEWS2: 0/).waitFor({state:"visible"});
        await page.getByLabel("SpO₂",{exact:true}).fill("97");
        await page.getByText(/NEWS2: 0/).waitFor({state:"visible"});
        await page.getByRole("button",{name:"C",exact:true}).click();
        await page.getByText(/NEWS2: 3/).waitFor({state:"visible"});
        await page.getByLabel("SpO₂",{exact:true}).fill("101");
        await page.getByText(/NEWS2: —/).waitFor({state:"visible"});
        await page.goto(origin + "/tools/weight-joule-dose");
        await page.getByTestId("wjd-input-age").fill("5");
        await page.getByTestId("weight-joule-result").getByText("72 J",{exact:true}).waitFor();
        await page.getByTestId("wjd-input-weight").fill("-1");
        await page.getByTestId("wjd-invalid-weight").waitFor();
        await page.getByTestId("weight-joule-result").getByText("— J",{exact:true}).waitFor();
        await page.getByTestId("wjd-input-weight").fill("6");
        await page.getByTestId("weight-joule-result").getByText("24 J",{exact:true}).waitFor();
        await page.getByTestId("wjd-compact-doses").getByText("1,5 mg",{exact:true}).waitFor();
        await page.getByRole("button",{name:"Indstillinger",exact:true}).filter({hasText:"⚙"}).click();
        await page.getByTestId("wjd-med-expand-ketamine").click();
        await page.getByTestId("wjd-med-dose-unit-ketamine").click();
        await page.waitForFunction(()=>document.querySelector('[data-testid="wjd-med-dose-ketamine"]')?.value==="0,00025");
        await page.getByRole("button",{name:"Gem indstillinger",exact:true}).click();
        await page.getByTestId("wjd-compact-doses").getByText("0,0015 g",{exact:true}).waitFor();
        await page.waitForTimeout(500); // remount/settle regression: measured input must stay unchanged.
        assert.equal(await page.getByTestId("wjd-input-weight").inputValue(),"6");
        await page.getByTestId("wjd-compact-doses").getByText(/0,06 mL/).first().waitFor();
        await page.getByRole("button",{name:"Indstillinger",exact:true}).filter({hasText:"⚙"}).click();
        await page.getByTestId("wjd-med-expand-ketamine").click();
        await page.getByTestId("wjd-med-quantity-kind-ketamine").click();
        await page.waitForFunction(()=>document.querySelector('[data-testid="wjd-med-dose-ketamine"]')?.value==="0");
        await page.getByRole("button",{name:"Gem indstillinger",exact:true}).click();
        await page.getByText(/Ret ugyldige medicinværdier/).waitFor();
        await page.getByRole("button",{name:"Luk",exact:true}).filter({hasText:"✕"}).click();
        await page.getByTestId("wjd-compact-doses").getByText("0,0015 g",{exact:true}).waitFor();
        await page.waitForTimeout(500); // remount/settle regression: measured input must stay unchanged.
        assert.equal(await page.getByTestId("wjd-input-weight").inputValue(),"6");
        // A second remount without saving must also leave patient weight intact.
        await page.getByRole("button",{name:"Indstillinger",exact:true}).filter({hasText:"⚙"}).click();
        await page.getByRole("button",{name:"Luk",exact:true}).filter({hasText:"✕"}).click();
        await page.getByTestId("wjd-input-weight").waitFor();
        await page.waitForTimeout(500);
        assert.equal(await page.getByTestId("wjd-input-weight").inputValue(),"6");
        await page.getByTestId("wjd-compact-doses").getByText("0,0015 g",{exact:true}).waitFor();
        const measuredWheel = page.getByTestId("wjd-ruler-track-weight");
        await measuredWheel.waitFor();
        await page.waitForFunction(()=>Math.abs(document.querySelector('[data-testid="wjd-ruler-track-weight"]')?.scrollLeft - 5*36) < 2);
        // Browser user wheel event then actual horizontal scroll, not a tick press.
        await measuredWheel.hover();
        await page.mouse.wheel(72,0);
        await page.waitForFunction(()=>document.querySelector('[data-testid="wjd-input-weight"]')?.value === "8");
        await page.getByTestId("weight-joule-result").getByText("32 J",{exact:true}).waitFor();



                // Burn estimation: partial region labels and live horizontal wheel in real RN Web.
        await page.goto(origin + "/tools/brandsaar");
        const arm=page.getByTestId("burn-map-leftArm");
        await arm.click({timeout:30000});
        await page.getByTestId("burn-front-1").click();
        await page.getByTestId("burn-region-done").click();
        await arm.getByText(/4[,.]5%/).waitFor({state:"visible"});
        assert.equal(await arm.getByText("50%",{exact:true}).count(),0);
        await page.getByTestId("burn-map-leftLeg").click();
        await page.getByTestId("burn-front-1").click();
        await page.getByTestId("burn-back-0.5").click();
        await page.getByTestId("burn-region-done").click();
        await page.waitForFunction(()=>document.querySelector('[data-testid="burn-total"]')?.textContent?.trim()==="18%");
        await page.getByTestId("burn-fluids").click();
        const weightInput=page.getByTestId("burn-weight");
        await weightInput.waitFor({state:"visible"});
        assert.equal(await weightInput.inputValue(),"");
        const wheel=page.getByTestId("wjd-ruler-track-weight");
        await wheel.waitFor({state:"visible"});
        // Wait for initial layout/positioning, then emulate a browser scroll (no tap/drag callback).
        await page.waitForFunction(()=>Math.abs(document.querySelector('[data-testid="wjd-ruler-track-weight"]')?.scrollLeft-69*36)<2);
        await wheel.evaluate(el=>{el.scrollLeft=79*36;});
        await page.waitForFunction(()=>document.querySelector('[data-testid="burn-weight"]')?.value==="80");
        await page.waitForFunction(()=>document.querySelector('[data-testid="burn-fluid-total"]')?.textContent?.replace(/[^0-9]/g,"")==="4320");
        await wheel.evaluate(el=>{el.scrollLeft=89*36;});
        await page.waitForFunction(()=>document.querySelector('[data-testid="burn-weight"]')?.value==="90");
        await page.waitForFunction(()=>document.querySelector('[data-testid="burn-fluid-total"]')?.textContent?.replace(/[^0-9]/g,"")==="4860");

        // A fresh child assessment displays only the child artwork.
        await page.goto(origin + "/tools/brandsaar");
        await page.getByTestId("burn-child").click();
        await page.getByTestId("burn-art-child").waitFor({state:"visible"});
        assert.equal(await page.getByTestId("burn-art-adult").count(),0);
        await page.getByTestId("burn-map-torso").click();
        await page.getByTestId("burn-front-1").click();
        await page.getByTestId("burn-back-0.5").click();
        await page.getByTestId("burn-region-done").click();
        await page.waitForFunction(()=>document.querySelector('[data-testid="burn-total"]')?.textContent?.trim()==="27%");
        await page.getByTestId("burn-map-torso").click();
        await page.getByTestId("burn-front-0").click();
        await page.getByTestId("burn-region-done").click();
        await page.waitForFunction(()=>document.querySelector('[data-testid="burn-total"]')?.textContent?.trim()==="9%");

        await page.goto(origin + "/tools/assessment-tools/bloodgas");
        await page.getByRole("button",{name:"Jeg forstår",exact:true}).click({timeout:30000});
        const acid=page.getByRole("button",{name:"Syre-base",exact:true});
        const electrolytes=page.getByRole("button",{name:"Elektrolytter",exact:true});
        const crp=page.getByRole("button",{name:"CRP",exact:true});
        await acid.waitFor({state:"visible"});
        await assertDocked();
        const vgasScroll=page.getByTestId("vgas-scroll");
        const vgasToolbar=page.getByTestId("vgas-toolbar");
        const assertVgasBounds=async()=>{
          const scroll=await vgasScroll.boundingBox(), toolbar=await vgasToolbar.boundingBox(), footer=await toolFooter.boundingBox();
          assert.ok(scroll && toolbar && footer && scroll.y>=toolbar.y+toolbar.height-1 && footer.y-(scroll.y+scroll.height)>=-1 && footer.y-(scroll.y+scroll.height)<=8,JSON.stringify({scroll,toolbar,footer}));
        };
        await assertVgasBounds();
        const assessButton=page.getByRole("button",{name:"Vurdér prøvesvar",exact:true});
        await assessButton.scrollIntoViewIfNeeded();
        await assertVisibleInViewport(assessButton,viewport);
        const assertInsideScroll=async locator=>{
          const box=await locator.boundingBox(), scroll=await vgasScroll.boundingBox();
          assert.ok(box && scroll && box.y>=scroll.y-1 && box.y+box.height<=scroll.y+scroll.height+1,JSON.stringify({box,scroll}));
        };
        await assertInsideScroll(assessButton);
        await crp.scrollIntoViewIfNeeded();
        await assertInsideScroll(crp);
        await vgasScroll.evaluate(el=>el.scrollTop=0);
        await assertInsideScroll(acid);
        assert.equal(await acid.getAttribute("aria-expanded"),"false");
        assert.equal(await electrolytes.getAttribute("aria-expanded"),"false");
        assert.equal(await crp.getAttribute("aria-expanded"),"false");
        await acid.click();
        await page.getByLabel("pH",{exact:true}).fill("7,3");
        await electrolytes.click();
        assert.equal(await acid.getAttribute("aria-expanded"),"false");
        assert.equal(await electrolytes.getAttribute("aria-expanded"),"true");
        await crp.click();
        assert.equal(await electrolytes.getAttribute("aria-expanded"),"false");
        await page.getByRole("button",{name:"Vurdering",exact:true}).click();
        await assertVgasBounds();
        await page.getByText("Syre-base: ufuldstændig (pH, pCO₂ og HCO₃ kræves).",{exact:true}).waitFor({state:"visible"});
        const details=page.getByRole("button",{name:"Alle fund og forbehold",exact:true});
        assert.equal(await details.getAttribute("aria-expanded"),"false");
        await details.click();
        assert.equal(await details.getAttribute("aria-expanded"),"true");

        await page.goto(origin + "/tools/assessment-tools/spinal-trauma");
        await page.getByText("NKR - Rygsøjletraume", { exact: true }).waitFor({ state: "visible" });
        assert.equal(await page.getByText("NKR - Rygsøjletraume", { exact: true }).count(), 1);
        assert.equal(await page.getByText("Flow: traume mod rygsøjlen", { exact: true }).count(), 0);
        await page.getByText("Isoleret penetrerende traume?", { exact: true }).waitFor({ state: "visible" });

        await page.goto(origin + "/tools/assessment-tools/behavioural-geriatric");
        await page.getByText("Adfærd & Geriatri", { exact: true }).first().waitFor({ state: "visible" });
        assert.equal(await page.getByText("Adfærd & Geriatri", { exact: true }).count(), 1);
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
        await context.grantPermissions(["geolocation"], { origin });
        await context.setGeolocation({ latitude: 55.67, longitude: 12.52, accuracy: 10 });
        destinationAddresses = ["13", "15", "11", "9", "17"].map((n, i) => makeAddress("Valbyholm", n, "2500", "Valby", 5+i));
        await page.goto(origin + "/tools/destination");
        await page.getByText("Visitation", { exact: true }).first().waitFor({ state: "visible" });
        assert.equal(await page.getByText("Visitation", { exact: true }).count(), 1);
        const gpsChoices = page.getByTestId("destination-gps-confirmation");
        const destination = page.getByTestId("destination-result");
        await gpsChoices.getByRole("button", { name: "Valby", exact: true })
          .waitFor({ state: "visible", timeout: 30000 });
        assert.equal(await gpsChoices.getByRole("button", { name: /Valbyholm/ }).count(), 0);
        assert.equal(await destination.isVisible(), false);
        await gpsChoices.getByRole("button", { name: "Valby", exact: true }).click();
        await destination.getByText(/Hvidovre/).first().waitFor({ state: "visible" });

        // A confirmed Valby address is still held for neurology. Returning
        // to an undisputed selection must restore the ordinary result.
        const changeDepartment = async (label) => {
          await page.getByTestId("destination-department-toggle").press("Enter");
          await page.getByRole("button", { name: label, exact: true }).press("Enter");
        };
        await changeDepartment("Neurologi");
        const warning = page.getByTestId("destination-source-warning");
        await warning.getByText("Modtagested ikke bekræftet").waitFor();
        assert.equal(await warning.getAttribute("role"), "alert");
        for (const control of ["result", "phone-call", "manual-hospital-toggle"]) {
          assert.equal(await page.getByTestId("destination-" + control).count(), 0);
        }
        await changeDepartment("Skadestue");
        await destination.getByText(/Hvidovre/).first().waitFor();
        assert.equal(await warning.count(), 0);

        destinationAddresses = [makeAddress("Valby Langgade", "13", "1799", "København V")];
        await page.reload();
        const cityChoice = gpsChoices.getByRole("button", { name: "Valby Langgade 13, 1799 København V", exact: true });
        await cityChoice.waitFor({ state: "visible", timeout: 30000 });
        assert.equal(await destination.isVisible(), false);
        await cityChoice.click();
        await destination.waitFor({ state: "visible" });
        await page.getByText("Valby Langgade 13 · Vesterbro", { exact: true }).waitFor({ state: "visible" });

        destinationAddresses = [makeAddress("Jagtvej", "119", "2200", "København N")];
        await page.reload();
        const splitStreet = gpsChoices.getByRole("button", { name: "Jagtvej 119, 2200 København N", exact: true });
        await splitStreet.waitFor({ state: "visible", timeout: 30000 });
        assert.equal(await destination.isVisible(), false);
        await splitStreet.click();
        await destination.waitFor({ state: "visible" });
        await page.getByText("Jagtvej 119 · Nørrebro - ydre", { exact: true }).waitFor({ state: "visible" });

        destinationAddresses = [makeAddress("Haveforeningen 1907 Kongelundsvej", "12A", "2300", "København S")];
        await page.reload();
        const knownGarden = gpsChoices.getByRole("button", { name: /1907 Kongelundsvej 12A/ });
        await knownGarden.waitFor({ state: "visible", timeout: 30000 });
        assert.equal(await destination.isVisible(), false);
        await knownGarden.click();
        await destination.waitFor({ state: "visible" });

        // Synthetic local test only: no production account, backend or patient data.
        await page.goto(origin + "/tools/assessment-tools/cardiac-resus");
        await page.getByRole("button", { name: "Start", exact: true }).click({ timeout: 30000 });
        await page.getByRole("button", { name: "Afslut session", exact: true }).waitFor({ state: "visible" });
        assert.equal(await toolFooter.count(),0,"Active resuscitation stays distraction-free");
        portalDown = true;
        await page.reload();
        await page.getByRole("button", { name: "Afslut session", exact: true }).waitFor({ state: "visible", timeout: 30000 });
        await page.goto(origin + "/tools/assessment-tools/cardiac-resus");
        await page.getByRole("button", { name: "Fortsæt", exact: true }).waitFor({ state: "visible", timeout: 30000 });
      }
      if (viewport.width <= 430) {
        await page.emulateMedia({ reducedMotion: "reduce" });
        for (const [tool, labels] of [
          ["neurological", ["NIHSS", "PreSS", "HINTS"]],
          ["paediatric", ["APGAR", "FLACC"]],
        ]) {
          await page.goto(origin + "/tools/assessment-tools/" + tool);
          const tabs = page.getByTestId("assessment-tabs");
          await assertVisibleInViewport(tabs, viewport);
          const controls = [];
          for (const label of labels) {
            const control = tabs.getByRole("tab", { name: label, exact: true });
            await assertVisibleInViewport(control, viewport);
            const box = await control.boundingBox();
            assert.ok(box.width >= 44 && box.height >= 44, JSON.stringify({ label, viewport, box }));
            controls.push(control);
          }
          assert.equal(await controls[0].getAttribute("aria-selected"), "true");
          await controls[1].focus();
          await page.keyboard.press("Enter");
          assert.equal(await controls[1].getAttribute("aria-selected"), "true");
          assert.equal(await controls[0].getAttribute("aria-selected"), "false");
          await controls[0].click();
          assert.equal(await controls[0].getAttribute("aria-selected"), "true");
        }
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
