import assert from "node:assert/strict";
import { devices } from "playwright";
import { testArrestBrowser } from "./testArrestBrowser.mjs";

export async function testSafetyBrowser(browser, origin) {
  assert.equal(new URL(origin).hostname, "127.0.0.1");
  const isWebKit = browser.browserType().name() === "webkit";
  const context = await browser.newContext({
    ...(isWebKit ? devices["iPhone 13"] : {}),
    locale: "da-DK", viewport: { width: 320, height: 640 }, serviceWorkers: "block",
  });
  const errors = [];
  context.on("weberror", e => errors.push(e.error().message));
  context.setDefaultTimeout(15000);
  let portalDown = false;
  let cold = false;
  await context.route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    if (cold) return route.abort("internetdisconnected");
    if (url.pathname === "/api/auth/product-session") {
      const headers = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true",
        "access-control-allow-headers": "accept,content-type", "access-control-allow-methods": "GET,OPTIONS" };
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      return route.fulfill({ status: portalDown ? 503 : 200, headers, json: {
        user: { id: "safety-a", email: "fixture@example.test", emailVerified: true },
        entitlements: { ambuassist: { granted: true } }, expiresAt: "2099-01-01T00:00:00Z",
      } });
    }
    if (url.origin === origin && req.method() === "GET" && !url.pathname.startsWith("/api/")) return route.continue();
    return route.abort();
  });
  try {
    const page = await context.newPage();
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
      if (width <= 466) {
        assert.ok(back.x + back.width <= heading.x + 1 && heading.x + heading.width <= favourite.x + 1, JSON.stringify({back,heading,favourite}));
        await safe(footer);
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
    if (isWebKit) await testArrestBrowser(page,origin,()=>{portalDown=true;});
    assert.deepEqual(errors,[]);
    // Cold offline navigation is deliberately unavailable in this candidate.
    cold = true;
    const fresh = await context.newPage();
    await assert.rejects(fresh.goto(news));
    assert.equal(await fresh.getByText(/NEWS2:/).count(),0);
    console.log("Safety and inset scenarios passed in",browser.browserType().name());
  } finally { await context.close(); }
}
