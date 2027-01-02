import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const catalogue = JSON.parse(await readFile(new URL("../src/features/perks/published.json", import.meta.url), "utf8"));
const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const siestaUpcoming = today < "2027-01-01";
const release = {
  "cafe-nims": {
    ids: ["nims-ballerup"],
    restriction: "Kun ved private køb.",
    claim: "Vis gyldigt medarbejder-ID ved bestilling eller betaling.",
  },
  "kenneths-bageri": {
    ids: ["kenneths-ballerup", "kenneths-roedovre"],
    claim: "Vær i uniform.",
  },
  "restaurant-siesta": {
    ids: ["siesta-herlev", "siesta-glostrup"],
    claim: "Vis medarbejder-ID eller kom i uniform.",
  },
  "mcdonalds-hvidovre-hospital": {
    ids: ["mcd-hvidovre-hospital"],
    claim: "Erfaret af ambulancepersonale – skriftlig bekræftelse afventes. Spørg personalet inden køb.",
  },
  "cafe-nanis": {
    ids: ["nanis-frederiksberg"],
    claim: "Oplyst af ambulancepersonale – skriftlig bekræftelse afventes. Spørg personalet inden køb.",
    restriction: "Typisk ved fremmøde i uniform.",
  },
  "hilleroed-smoerrebroed": {
    ids: ["hilleroed-smoerrebroed-frederiksvaerksgade"],
    claim: "Vis gyldigt medarbejder-ID eller kom i uniform.",
  },
  "7eleven": {
    ids: ["7eleven-hilleroed-hospital"],
    claim: "Sundhedspersonale i uniform kan få rabat på udvalgte varer ved fremvisning af medarbejder-ID. Spørg personalet om de aktuelle tilbud.",
  },
  "kolumbia": {
    ids: ["kolumbia-damhustorvet"],
    claim: "Oplyst af ambulancepersonale – skriftlig bekræftelse afventes. Spørg personalet inden køb.",
    restriction: "Oplyst ved køb i restauranten i uniform eller ved fremvisning af medarbejder-ID.",
  },
};

// Only the protected tool routes may exist. Simulate an empty remembered-device
// session locally so a failed session lookup cannot call the real Portal.
export async function checkSignedOutPerks(browser, origin) {
  const root = "dist/_expo/static/js/web";
  const bundles = (await readdir(root)).filter((file) => file.endsWith(".js"));
  assert.ok(bundles.length, "No web application bundle to inspect");
  const code = (await Promise.all(bundles.map((file) => readFile(root + "/" + file, "utf8")))).join("\n");
  for (const shop of catalogue) {
    for (const branch of shop.branches) assert.ok(code.includes(branch.id), "Bundle omits " + branch.id);
  }
  for (const marker of [
    "demo-branch-", "demo-kaffevagt", "crew-demo", "local-review", "Start test", "Beskyttet test",
    "Fik du rabatten?", "offer-feedback", "EXPO_PUBLIC_CREW_PERKS", "EXPO_PUBLIC_AA_REVIEW_ORIGIN",
  ]) assert.equal(code.includes(marker), false, "Unexpected release marker " + marker);
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, serviceWorkers: "block" });
  try {
    for (const path of ["/crew-demo", "/crew-demo?id=demo-branch-rh", "/crew-review"]) {
      assert.equal((await context.request.get(origin + path)).status(), 404);
    }
    let response;
    let feedbackRequests = 0;
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.includes("offer-feedback")) { feedbackRequests++; return route.abort(); }
      if (url.origin === origin) return route.continue();
      if (url.pathname === "/auth/ambuassist/resume") {
        const destination = new URL(url.searchParams.get("returnTo"));
        assert.equal(destination.origin, origin);
        return route.fulfill({ status: 302, headers: { location: destination.href } });
      }
      if (url.pathname !== "/api/auth/product-session") return route.abort();
      const headers = {
        "access-control-allow-origin": origin, "access-control-allow-credentials": "true",
        "access-control-allow-headers": "accept,content-type", "access-control-allow-methods": "GET,OPTIONS",
      };
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      if (response === "offline") return route.abort("internetdisconnected");
      return route.fulfill({ status: response, headers, json: {} });
    });
    const page = await context.newPage();
    for (const [status, path, title] of [
      [401, "/tools/crew-perks", "Velkommen til AmbuAssist"],
      [401, "/tools/crew-perk?id=kenneths-roedovre&demo=1&review=1", "Velkommen til AmbuAssist"],
      [403, "/tools/crew-perks?demo=1&review=1", "AmbuAssist-adgang mangler"],
      [403, "/tools/crew-perk?id=nims-ballerup", "AmbuAssist-adgang mangler"],
      [401, "/tools/crew-perk?id=hilleroed-smoerrebroed-frederiksvaerksgade", "Velkommen til AmbuAssist"],
      [401, "/tools/crew-perk?id=7eleven-hilleroed-hospital", "Velkommen til AmbuAssist"],
      ["offline", "/tools/crew-perk?id=siesta-glostrup&review=1", "Adgang kunne ikke kontrolleres"],
    ]) {
      response = status;
      await page.goto(origin + path);
      await page.getByText(title, { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem("ambuassist:offline-access-v1")), null);
      assert.equal(await page.getByTestId("perks-list").count(), 0);
      assert.equal(await page.getByTestId("perks-detail").count(), 0);
      assert.equal(await page.getByText(/Prøv Mandskabsfordele/).count(), 0);
    }
    assert.equal(feedbackRequests, 0);
  } finally { await context.close(); }
}

async function checkOfferContrast(surface) {
  const discount = surface.getByTestId("perk-discount");
  const conditions = surface.getByTestId("perk-conditions");
  assert.equal(await discount.evaluate(el => getComputedStyle(el).color), "rgb(226, 199, 109)", "Offer uses the gold theme accent");
  assert.equal(await conditions.evaluate(el => getComputedStyle(el).color), "rgb(240, 238, 230)", "Conditions use the normal readable theme text");
}

async function checkSurface(surface) {
  assert.doesNotMatch(await surface.innerText(), /\bDEMO\b|Fiktiv|QR-eksempel|Fik du rabatten\?/i);
  assert.equal(await surface.getByTestId("perk-offer-feedback").count(), 0);
  assert.equal(await surface.locator('[data-testid^="demo-"]').count(), 0);
  assert.equal(await surface.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 &&
    document.documentElement.scrollWidth <= innerWidth), true, "No horizontal overflow");
}

async function checkLocation(page, list) {
  const hasPoints = catalogue.some((shop) => shop.branches.some((b) => b.point?.verified));
  const { width } = page.viewportSize();
  const near = list.getByRole("button", { name: "Nær mig", exact: true });
  assert.equal(await page.evaluate(() => window.perkLocations), 0);
  await near.press("Enter");
  if (!hasPoints || width === 320) {
    await list.getByText(/ikke tilgængelig/).waitFor();
    assert.equal(await page.evaluate(() => window.perkLocations), 0);
  } else {
    await list.getByText(width === 430 ? /Ingen adgang/ : /afstand i luftlinje/).waitFor();
    assert.equal(await page.evaluate(() => window.perkLocations), 1);
    if (width > 430) {
      assert.match(await list.innerText(), /\d,\d km/);
      await near.press("Enter");
      assert.doesNotMatch(await list.innerText(), /\d,\d km/);
    }
  }
  const area = list.getByRole("button", { name: "Område, Alle områder" });
  await area.press("Enter");
  await list.getByRole("group", { name: "Område" }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await area.getAttribute("aria-expanded"), "false");
  assert.ok(await area.evaluate((el) => document.activeElement === el));
  await area.press("Enter");
  await list.getByRole("button", { name: "Glostrup", exact: true }).press("Enter");
  await list.getByTestId("restaurant-siesta").getByText(/Glostrup/).first().waitFor();
  assert.equal(await list.getByTestId("kenneths-bageri").count(), 0);
  await list.getByRole("button", { name: "Nulstil filtre" }).press("Enter");
  await list.getByText(/8 steder · 10 afdelinger/i).waitFor();
  await area.press("Enter");
  await list.getByRole("button", { name: "Hillerød", exact: true }).press("Enter");
  await list.getByTestId("hilleroed-smoerrebroed").getByText(/20 % på menukortet/).waitFor();
  await list.getByTestId("7eleven").getByText(/Spørg efter personalerabat/).waitFor();
  assert.equal(await list.getByTestId("cafe-nims").count(), 0);
  assert.equal(await list.getByTestId("restaurant-siesta").count(), 0);
  await list.getByRole("button", { name: "Nulstil filtre" }).press("Enter");
  const search = list.getByLabel("Søg efter sted, adresse eller kategori");
  await search.fill("hilleroed");
  await list.getByTestId("hilleroed-smoerrebroed").waitFor();
  await list.getByTestId("7eleven").waitFor();
  assert.equal(await list.getByTestId("kenneths-bageri").count(), 0);
  await list.getByRole("button", { name: "Nulstil filtre" }).press("Enter");
  await list.getByText(/8 steder · 10 afdelinger/i).waitFor();
}

// Start from an authorized home page. Never submit an offer or contact a merchant.
export async function checkReleasedPerks(page, origin, nav, assertDocked) {
  assert.deepEqual(catalogue.map((shop) => shop.id).sort(), Object.keys(release).sort());
  const missingImages = page.viewportSize().width === 320;
  const blockImage = (route) => route.abort();
  if (missingImages) await page.route("**/*.webp*", blockImage);
  // Page-scoped mock, cleared by navigation before the clinical GPS tests.
  await page.evaluate((width) => {
    window.perkLocations = 0;
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: width === 320 ? undefined : {
        getCurrentPosition(success, fail) {
          window.perkLocations++;
          if (width === 430) return fail({ code: 1 });
          success({ coords: { latitude: 55.6941234, longitude: 12.5678912, accuracy: 35 } });
        },
        watchPosition() { throw new Error("Perks must not watch location"); },
      },
    });
  }, page.viewportSize().width);
  const search = page.getByTestId("home-tool-search");
  await search.fill("kaffe rabat");
  const directory = page.getByRole("button", { name: "Mandskabsfordele", exact: true });
  await directory.waitFor();
  assert.equal(await directory.count(), 1);
  await page.getByRole("button", { name: "Tilføj favorit · Mandskabsfordele", exact: true }).press("Enter");
  await nav.getByRole("tab", { name: "Favoritter" }).press("Enter");
  await page.getByTestId("home-section-header").getByText("Favoritter", { exact: true }).waitFor();
  await directory.press("Enter");
  const list = page.getByTestId("perks-list");
  await list.waitFor();
  await page.getByRole("button", { name: "Fjern favorit · Mandskabsfordele", exact: true }).press("Enter");
  await page.evaluate(() => document.documentElement.style.setProperty("--ambu-safe-bottom", "34px"));
  await assertDocked(34);
  await list.getByText(/8 steder · 10 afdelinger/i).waitFor();
  // Current merchants use official local wordmarks, the sourced vector, or neutral text.\n  // No category photographs. Photo and logo failures are covered by unit tests.\n  for (const shop of catalogue) await list.getByTestId(shop.id).getByTestId("perk-identity").waitFor();\n  assert.equal(await list.getByTestId("mcdonalds-hvidovre-hospital").getByTestId("perk-arches").count(), 1);
  for (const id of ["cafe-nims", "kenneths-bageri", "cafe-nanis", "hilleroed-smoerrebroed", "7eleven"]) {
    const wordmark = list.getByTestId(id).getByTestId("perk-wordmark");
    await wordmark.waitFor();
    await page.waitForFunction(id => { const el = document.querySelector(`[data-testid="${id}"] [data-testid="perk-wordmark"]`); const img = el?.tagName === "IMG" ? el : el?.querySelector("img"); return img?.complete && img.naturalWidth > 0 && new URL(img.src).origin === location.origin; }, id);
  }
  assert.equal(await list.getByTestId("restaurant-siesta").getByTestId("perk-name-tile").count(), 1);
  assert.equal(await list.getByTestId("kolumbia").getByTestId("perk-name-tile").count(), 1);

  const nanis = list.getByTestId("cafe-nanis");
  assert.match(await nanis.innerText(), /Gratis kaffe/);
  assert.match(await nanis.innerText(), /Typisk ved fremmøde i uniform/);
  assert.match(await nanis.innerText(), /Oplyst af ambulancepersonale/);
  await checkSurface(list);
  await checkLocation(page, list);

  const detail = page.getByTestId("perks-detail");
  const checkBranch = async (shop, branch) => {
    await page.waitForURL((url) => url.pathname === "/tools/crew-perk" && url.searchParams.get("id") === branch.id);
    await detail.getByTestId("perk-identity").waitFor();
    assert.equal(await detail.getByTestId("perk-arches").count(), shop.id === "mcdonalds-hvidovre-hospital" ? 1 : 0);
    const usesWordmark = ["cafe-nims", "kenneths-bageri", "cafe-nanis", "hilleroed-smoerrebroed", "7eleven"].includes(shop.id);
    assert.equal(await detail.getByTestId("perk-wordmark").count(), usesWordmark ? 1 : 0);
    assert.equal(await detail.getByTestId("perk-name-tile").count(), ["restaurant-siesta", "kolumbia"].includes(shop.id) ? 1 : 0);
    if (usesWordmark) await page.waitForFunction(() => { const el = document.querySelector('[data-testid="perks-detail"] [data-testid="perk-wordmark"]'); const img = el?.tagName === "IMG" ? el : el?.querySelector("img"); return img?.complete && img.naturalWidth > 0 && new URL(img.src).origin === location.origin; });
    const address = detail.getByTestId("perk-address");
    await address.waitFor();
    assert.match(await address.innerText(), /↗/);
    assert.ok((await address.innerText()).includes(branch.address));
    const text = (await detail.innerText()).replace(/\s+/g, " ");
    await checkOfferContrast(detail);
    for (const expected of [shop.name, branch.offer, release[shop.id].claim, release[shop.id].restriction]) {
      if (expected) assert.ok(text.includes(expected), "Missing terms for " + branch.id + " · " + expected);
    }
    assert.equal(text.split(branch.address).length - 1, 1);
    assert.equal(await detail.getByText("Adresse", { exact: true }).count(), 0);
    const titleRect = await detail.getByRole("heading", { name: shop.name, exact: true }).boundingBox();
    const addressRect = await address.boundingBox();
    assert.ok(titleRect && addressRect && addressRect.y >= titleRect.y, "Address is placed beneath merchant title");
    assert.equal(await detail.getByTestId("perk-website").count(), branch.website ? 1 : 0);
    assert.equal(await detail.getByTestId("perk-phone").count(), branch.phone ? 1 : 0);
    if(branch.phone) assert.equal(await detail.getByTestId("perk-phone").getAttribute("aria-label"), "Ring til stedet: " + branch.phone);
    assert.equal(await detail.getByText("Hvad får jeg?", { exact: true }).count(), 0);
    assert.equal(await detail.getByRole("button", { name: "Åbn i kort", exact: true }).count(), 0);
    assert.equal(await detail.getByRole("group", { name: "Vælg afdeling" }).count(), shop.branches.length > 1 ? 1 : 0);
    if (shop.id !== "mcdonalds-hvidovre-hospital" && shop.id !== "kolumbia" && shop.id !== "7eleven") assert.equal(await detail.getByText(branch.scope, { exact: true }).count(), 0);
    if (shop.id === "restaurant-siesta") {
      assert.doesNotMatch(text, /takeaway|afhentning|visningsform afventer/i);
      if (siestaUpcoming) {
        assert.match(text, /Kommende · Fra 01\.01\.2027/);
        assert.match(text, /Tilbuddet gælder ikke endnu/);
      } else {
        assert.doesNotMatch(text, /Kommende · Fra|Tilbuddet gælder ikke endnu/);
      }
    }
    if (branch.id === "mcd-hvidovre-hospital") {
      assert.match(text, /Erfaring fra mandskabet/i);
      assert.ok(text.includes(branch.scope));
      assert.equal(text.split("Spørg personalet inden køb.").length - 1, 1);
      assert.doesNotMatch(text, /Sådan får du rabatten|Senest bekræftet/i);
    }
    if (branch.id === "nanis-frederiksberg") {
      assert.match(text, /Oplysning fra mandskabet/i);
      assert.match(text, /Gratis kaffe/);
      assert.match(text, /Typisk ved fremmøde i uniform/);
      assert.equal(text.split("Spørg personalet inden køb.").length - 1, 1);
      assert.doesNotMatch(text, /Sådan får du rabatten|Senest bekræftet|Erfaring fra mandskabet/i);
    }
    if (branch.id === "kolumbia-damhustorvet") {
      assert.match(text, /Oplysning fra mandskabet/i);
      assert.ok(text.includes(branch.scope));
      assert.equal(text.split("Spørg personalet inden køb.").length - 1, 1);
      assert.doesNotMatch(text, /Sådan får du rabatten|Senest bekræftet|hele sortimentet|Erfaring fra mandskabet/i);
    }
    if (branch.id === "hilleroed-smoerrebroed-frederiksvaerksgade") {
      assert.match(text, /20 % på menukortet/);
      assert.match(text, /Vis gyldigt medarbejder-ID eller kom i uniform/);
      assert.ok(text.includes(branch.hours));
      assert.doesNotMatch(text, /online|levering|hele sortimentet|Oplysning fra mandskabet/i);
    }
    if (branch.id === "7eleven-hilleroed-hospital") {
      assert.match(text, /Spørg efter personalerabat/);
      assert.match(text, /Sundhedspersonale i uniform.*fremvisning af medarbejder-ID/);
      assert.ok(text.includes(branch.scope));
      assert.ok(text.includes(branch.hours));
      assert.doesNotMatch(text, /\d\s*%|online|levering|hele sortimentet|Oplysning fra mandskabet/i);
    }
    const terms = detail.getByTestId("collapsible-trigger");
    if (shop.id === "restaurant-siesta") {
      await terms.press("Enter");
      await detail.getByText(branch.purchase, { exact: true }).waitFor();
      assert.equal(await detail.getByText(branch.purchase, { exact: true }).count(), 1);
      const expanded = (await detail.innerText()).replace(/\s+/g, " ");
      assert.equal(expanded.split("01.01.2027").length - 1, 1);
      assert.match(expanded, /Senest bekræftet 29\.12\.2026/);
      await terms.press("Enter");
    } else if (["hilleroed-smoerrebroed", "7eleven"].includes(shop.id)) {
      await terms.press("Enter");
      await detail.getByText(branch.purchase, { exact: true }).waitFor();
      assert.match(await detail.innerText(), /Senest bekræftet 02\.01\.2027/);
      await terms.press("Enter");
    } else {
      assert.equal(await terms.count(), 0);
      assert.equal(await detail.getByText(branch.purchase, { exact: true }).count(), 0);
    }
    // Intercept the external website/map action; never open a real merchant or maps page.
    await page.evaluate(() => { window.perkOpened = []; window.open = (url) => { window.perkOpened.push(String(url)); return { opener: null }; }; });
    await detail.getByTestId("perk-website").click();
    assert.ok((await page.evaluate(() => window.perkOpened)).includes(branch.website));
    await address.click();
    const chooser = detail.getByTestId("perk-map-chooser");
    await page.waitForFunction(() => window.perkOpened.some(url => url.includes("google.com/maps/search")) || !!document.querySelector('[data-testid="perk-map-chooser"]'));
    if (await chooser.count()) {
      await chooser.getByRole("button", { name: "Google Maps", exact: true }).click();
    }
    const expectedMap = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(branch.address);
    assert.ok((await page.evaluate(() => window.perkOpened)).includes(expectedMap), "Map opens selected branch address");
    await detail.getByTestId("perk-map-change").waitFor();
    await checkSurface(detail);
  };
  for (const shop of catalogue) {
    assert.deepEqual(shop.branches.map((b) => b.id).sort(), [...release[shop.id].ids].sort());
    const row = list.getByTestId(shop.id);
    await row.waitFor();
    const [first, second] = shop.branches;
    const summary = (await row.innerText()).replace(/\s+/g, " ");
    await checkOfferContrast(row);
    for (const term of [first.offer, release[shop.id].restriction, release[shop.id].claim]) {
      if (term) assert.ok(summary.includes(term), "Missing list terms for " + shop.id + " · " + term);
    }
    if (shop.id === "restaurant-siesta") {
      assert.doesNotMatch(summary, /takeaway|afhentning|visningsform afventer/i);
      if (siestaUpcoming) assert.match(summary, /Kommende · Fra 01\.01\.2027/);
      else assert.doesNotMatch(summary, /Kommende · Fra/);
    }
    // Exercise the real pointer/touch-style route as on a phone. Keep keyboard
    // coverage for filters and branch switching above and below.
    await row.click();
    try { await checkBranch(shop, first); }
    catch (error) { console.error("Directory detail failure", shop.id, first.id, page.viewportSize(), page.url()); throw error; }
    if (second) {
      const choose = detail.getByRole("group", { name: "Vælg afdeling" });
      await choose.getByRole("button", { pressed: false }).press("Enter");
      await checkBranch(shop, second);
      // Reload the actual switched branch URL, without navigation state.
      await page.reload();
      await checkBranch(shop, second);
      assert.ok(!(await detail.getByTestId("perk-address").innerText()).includes(first.address));
    }
    await page.getByRole("button", { name: "Back", exact: true }).press("Enter");
    await page.waitForURL(/\/tools\/crew-perks$/);
    await list.waitFor();
  }
  await page.goto(origin + "/tools/crew-perk?id=demo-branch-rh");
  await page.getByText("Tilbuddet er ikke længere tilgængeligt.", { exact: true }).waitFor();
  assert.equal(await detail.count(), 0);
  if (missingImages) await page.unroute("**/*.webp*", blockImage);
  await page.goto(origin + "/home");
  await assertDocked();
}
