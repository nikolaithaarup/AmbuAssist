import assert from "node:assert/strict";
import { devices } from "playwright";
import { testArrestBrowser } from "./testArrestBrowser.mjs";

// Exercise the browser's actual CSS env() insets in addition to the portable
// CSS-variable scenarios. This does not model a hinge or an installed app.
async function testRotatingInsets(page, back, footer, inputs) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await page.evaluate(() => {
      document.documentElement.style.removeProperty("--ambu-safe-left");
      document.documentElement.style.removeProperty("--ambu-safe-right");
    });
    for (const [width, height, left, right, top, bottom] of [
      [390, 844, 0, 0, 47, 34],
      [780, 360, 84, 0, 0, 21],
      [780, 360, 0, 84, 0, 21],
    ]) {
      await page.setViewportSize({ width, height });
      await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { left, right, top, bottom } });
      // The provider reports a changed side after a transition. A check of
      // the settled layout alone misses fields hidden during the first frames.
      if (right === 84) {
        const frames = await page.evaluate(async () => {
          const samples = [];
          for (let frame = 0; frame < 8; frame++) {
            await new Promise(resolve => requestAnimationFrame(resolve));
            samples.push(Array.from(document.querySelectorAll("input[aria-label]"))
              .map(element => element.getBoundingClientRect())
              .filter(box => box.width > 0)
              .map(({ left, right }) => [left, right]));
          }
          return samples;
        });
        for (const [frame, fields] of frames.entries()) {
          assert.equal(fields.length, inputs.length);
          for (const [x0, x1] of fields) {
            assert.ok(x0 >= left - 1 && x1 <= width - right + 1,
              JSON.stringify({ frame, width, left, right, x0, x1 }));
          }
        }
      }
      // Vertical positioning still depends on the safe-area provider.
      await page.waitForFunction(({ left, right, top, bottom }) => {
        const bounds = selector => document.querySelector(selector)?.getBoundingClientRect();
        const header = bounds('[aria-label="Back"]');
        const nav = bounds('[data-testid="ambu-bottom-navigation"]');
        const field = bounds("input");
        return [header, nav, field].every(box => box && box.left >= left - 1 &&
          box.right <= innerWidth - right + 1) &&
          header.top >= top - 1 && header.bottom <= nav.top &&
          Math.abs(innerHeight - nav.bottom - bottom) <= 2;
      }, { left, right, top, bottom });
      for (const control of [back, footer, ...inputs]) {
        const box = await control.boundingBox();
        assert.ok(box && box.x >= left - 1 && box.x + box.width <= width - right + 1,
          JSON.stringify({ width, height, left, right, box }));
      }
    }
  } finally {
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: {} });
    await cdp.detach();
  }
}

async function testInterruptedOwner(page, origin) {
  const landing = origin + "/tools/assessment-tools/cardiac-resus";
  const owner = await page.context().newPage();
  const button = (target, name) => target.getByRole("button", { name, exact: true });
  try {
    await owner.goto(landing);
    await button(owner, "Start").click();
    await button(owner, "Registrér Adrenalin").click();
    await owner.getByText("Adrenalin givet", { exact: true }).waitFor();
    // Simulate a wall clock jump on wake, then restore the clock. Uncertainty
    // must stay latched until a new recording, even after the clock recovers.
    await owner.evaluate(() => {
      const original = Date.now;
      try {
        Date.now = () => original() + 60_000;
        document.dispatchEvent(new Event("visibilitychange"));
      } finally { Date.now = original; }
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await owner.getByText(/^Tidsafvigelse\./).waitFor();
    await owner.getByText("Tid usikker", { exact: true }).waitFor();
    await page.goto(landing);
    await page.bringToFront();
    await button(page, "Start").click();
    await page.getByText(/Kan ikke starte sikkert/).waitFor();
  } finally {
    // Deliberately skip unload handlers to model loss of the owner document.
    await owner.close({ runBeforeUnload: false });
  }
  await page.waitForFunction(async () => !(await navigator.locks.query()).held
    .some(lock => lock.name === "ambuassist.exclusive-tool.v1"));
  await button(page, "Start").click();
  await button(page, "Registrér Adrenalin").waitFor();
  assert.equal(await page.getByText("Adrenalin givet", { exact: true }).count(), 0);
  assert.equal(await page.getByText(/^Tidsafvigelse\./).count(), 0);
}

export async function testSafetyBrowser(browser, origin) {
  assert.equal(new URL(origin).hostname, "127.0.0.1");
  const isWebKit = browser.browserType().name() === "webkit";
  const context = await browser.newContext({
    ...(isWebKit ? devices["iPhone 13"] : {}),
    locale: "da-DK", viewport: { width: 320, height: 640 }, serviceWorkers: "block",
  });
  const errors = [];
  context.on("weberror", e => errors.push(e.error().message));
  context.setDefaultTimeout(30000);
  let portalDown = false;
  let forbidden = false;
  const geocode = [];
  let cold = false;
  await context.route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    if (cold) return route.abort("internetdisconnected");
    if (url.origin === origin && url.pathname === "/api/destination-geocode") {
      geocode.push([req.method(), url.search, req.postData()]);
      return route.fulfill({ json: { enabled: false } });
    }
    if (url.pathname === "/api/auth/product-session") {
      const headers = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true",
        "access-control-allow-headers": "accept,content-type", "access-control-allow-methods": "GET,OPTIONS" };
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      if (forbidden) return route.fulfill({ status: 403, headers });
      return route.fulfill({ status: portalDown ? 503 : 200, headers, json: {
        user: { id: "safety-a", email: "fixture@example.test", emailVerified: true },
        entitlements: { ambuassist: { granted: true } }, expiresAt: "2099-01-01T00:00:00Z",
      } });
    }
    if (url.origin === origin && req.method() === "GET" && !url.pathname.startsWith("/api/")) return route.continue();
    return route.abort();
  });
  try {
    let page = await context.newPage();
    const button = name => page.getByRole("button", { name, exact: true });
    const text = label => page.getByText(label, { exact: true }).waitFor({ state: "visible" });
    const inputs = ["Resp. frekvens (RF)", "SpO₂", "Systolisk BT", "Puls", "Temperatur"]
      .map(label => page.getByLabel(label, { exact: true }));
    const news = origin + "/tools/assessment-tools/news2";
    await page.goto(news);
    await text("NEWS2: —");
    await button("Skala 2").focus();
    await page.keyboard.press("Enter");
    await button("Nej").click();
    await button("A").click();
    for (const [i, value] of ["16", "97", "120", "70", "37"].entries()) await inputs[i].fill(value);
    await text("NEWS2: 0");
    await button("Ja").click();
    await text("NEWS2: 5");
    await button("C").click();
    await text("NEWS2: 8");
    await inputs[1].fill("101");
    await text("NEWS2: —");
    await page.getByText(/^Enkelt-parameter score 3/).waitFor({state:"visible"});
    await page.getByRole("checkbox", { name: /SpO₂ · Kan ikke måles/ }).click();
    await text("NEWS2: —");
    assert.equal(await page.getByText(/NEWS 0: Lav risiko/).count(), 0);
    const star = page.getByRole("button",{ name: /Tilføj favorit · NEWS2/ });
    const title = page.getByRole("heading", { name: "NEWS2", exact: true }).first();
    const footer = page.getByTestId("ambu-bottom-navigation").filter({visible:true});
    const disclosure = page.getByTestId("clinical-disclosure-trigger");
    await page.addStyleTag({ content: 'input { font-size: 23px !important } [role=heading] {font-size: 19px !important;line-height: 23px !important}' });
    for (const [width, height, left, right] of [
      [320,640,0,0],[466,800,0,84],[466,800,84,0],[780,360,0,84],[780,360,84,0],[1280,800,0,0],
    ]) {
      await page.setViewportSize({width,height});
      await page.evaluate(async ([l,r])=>{
        document.documentElement.style.setProperty("--ambu-safe-left", l + "px");
        document.documentElement.style.setProperty("--ambu-safe-right", r + "px");
        await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
      },[left,right]);
      const safe = async locator=>{
        await locator.waitFor({state:"visible"});
        const box = await locator.boundingBox();
        assert.ok(box && box.x >= left-1 && box.x + box.width <= width-right+1,
          JSON.stringify({control:String(locator),box,width,left,right}));
        return box;
      };
      const back = await safe(button("Back"));
      const heading = await safe(title);
      const favourite = await safe(star);
      await safe(footer);
      if (width <= 466) {
        assert.ok(back.x + back.width <= heading.x + 1 && heading.x + heading.width <= favourite.x + 1, JSON.stringify({back,heading,favourite}));
      }
      for (const input of inputs) await safe(input);
      if (width === 466) {
        await disclosure.click();
        await safe(page.getByTestId("clinical-disclosure-scroll"));
        const close = page.getByTestId("clinical-disclosure-close");
        await safe(close);
        await close.click();
      }
    }
    if (!isWebKit) await testRotatingInsets(page, button("Back"), footer, inputs);
    await page.setViewportSize({width:390,height:780});
    await page.goto(origin+"/tools/weight-joule-dose");
    await page.getByTestId("wjd-input-age").fill("5");
    await page.getByTestId("wjd-input-weight").fill("0");
    await page.getByText(/^Ugyldig vægt/).waitFor({state:"visible"});
    await page.getByTestId("wjd-input-age").fill("6");
    assert.equal(await page.getByTestId("wjd-input-weight").inputValue(),"0");
    await page.goto(origin+"/tools/assessment-tools/behavioural-geriatric");
    const tab = name=>page.getByRole("tab",{name,exact:true});
    await tab("CFS").click();
    await page.getByTestId("cfs-level-5").click();
    await tab("ABC-STAMP").click();
    await tab("CFS").click();
    assert.equal(await page.getByTestId("cfs-level-5").getAttribute("aria-checked"), "true");
    await page.goto(origin+"/tools/assessment-tools/nihss");
    await page.getByRole("button",{name:/Tilføj favorit · NIHSS/}).click();
    await page.reload();
    await page.getByRole("button",{name:/Fjern favorit · NIHSS/}).waitFor({state:"visible"});
    // Keep storage and the browser partition, but release previous navigation
    // histories before the two-tab exercise and location fixture.
    if (isWebKit) {
      await page.close();
      page = await context.newPage();
      await page.setViewportSize({ width: 390, height: 780 });
      await page.goto(origin + "/watch.css");
      await testArrestBrowser(page, origin, () => { portalDown = true; });
    }
    await page.close();
    page = await context.newPage();
    await page.setViewportSize({ width: 390, height: 780 });
    portalDown = false;
    await page.addInitScript(() => {
      window.positionAttempts = 0;
      const attempted = () => { window.positionAttempts++; };
      Object.defineProperty(navigator, "geolocation", {
        configurable: true, value: { getCurrentPosition: attempted, watchPosition: attempted },
      });
    });
    await page.goto(origin + "/tools/destination");
    await page.getByTestId("destination-revision").getByText(/Medfølgende · Aktualitet ukendt/).waitFor();
    assert.deepEqual(geocode, []);
    await page.getByTestId("destination-primary-gps").getByRole("button").click();
    await text("GPS-opslag er ikke tilgængeligt. Vælg adressen manuelt.");
    assert.equal(await page.evaluate(() => window.positionAttempts), 0);
    assert.deepEqual(geocode, [["GET", "", null]]);
    // Malformed local publications could mask withdrawn destinations.
    const cacheKey = "ambuassist_visitation_regionh_v1";
    await page.evaluate(key => localStorage.setItem(key, "{bad-fixture"), cacheKey);
    await page.reload();
    await page.getByTestId("destination-cache-unavailable").waitFor();
    for (const id of ["result", "phone-call", "primary-gps", "manual-hospital-toggle"]) {
      assert.equal(await page.getByTestId("destination-" + id).count(), 0);
    }
    assert.equal(await page.evaluate(key => localStorage.getItem(key), cacheKey), "{bad-fixture");

    await testInterruptedOwner(page, origin);
    // A positive continuity marker must never overrule a direct denial.
    const marker = "ambuassist:offline-access-v1";
    assert.ok(await page.evaluate(key => localStorage.getItem(key), marker));
    forbidden = true;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await text("AmbuAssist-adgang mangler");
    assert.equal(await button("Registrér Adrenalin").count(), 0);
    await page.waitForFunction(key => localStorage.getItem(key) === null, marker);
    forbidden = false;
    portalDown = true;
    await page.reload();
    await text("Adgang kunne ikke kontrolleres");
    assert.equal(await button("Registrér Adrenalin").count(), 0);
    assert.deepEqual(errors,[]);
    // Cold offline navigation is deliberately unavailable in this candidate.
    cold = true;
    const fresh = await context.newPage();
    await assert.rejects(fresh.goto(news));
    assert.equal(await fresh.getByText(/NEWS2:/).count(),0);
    console.log("Safety and inset scenarios passed in",browser.browserType().name());
  } finally { await context.close(); }
}
