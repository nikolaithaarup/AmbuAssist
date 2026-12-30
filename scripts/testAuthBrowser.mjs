import assert from "node:assert/strict";

/** Synthetic accounts only. Even Portal and analytics requests must stay on the test machine. */
export async function testAuthBrowser(browser, origin) {
  const local = new URL(origin);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(local.hostname));
  const context = await browser.newContext({
    viewport: { width: 390, height: 780 },
    serviceWorkers: "block",
  });
  context.setDefaultTimeout(20000);
  const sessionPath = "/api/auth/product-session";
  const logoutPath = "/api/auth/ambuassist/device/logout";
  const headers = {
    "access-control-allow-origin": local.origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "accept,content-type",
    "access-control-allow-methods": "GET,POST,OPTIONS",
  };
  let identity = "synthetic-a";
  let portalDown = false;
  let shortEntitlement = false;
  let holdLookup;
  let lookupCount = 0;
  let revocations = 0;
  const errors = [];
  context.on("weberror", (error) => errors.push(error.error().message));
  await context.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === sessionPath || url.pathname === logoutPath) {
      if (req.method() === "OPTIONS")
        return route.fulfill({ status: 204, headers });
      if (url.pathname === logoutPath) {
        assert.equal(req.method(), "POST");
        revocations++;
        return route.fulfill({ status: 204, headers });
      }
      lookupCount++;
      if (portalDown) return route.fulfill({ status: 503, headers });
      const json = {
        user: {
          id: identity,
          email: identity + "@example.test",
          emailVerified: true,
        },
        entitlements: {
          ambuassist: {
            granted: true,
            expiresAt: shortEntitlement
              ? new Date(Date.now() + 2000).toISOString()
              : null,
          },
        },
        expiresAt: "2099-01-01T00:00:00.000Z",
      };
      if (holdLookup) await holdLookup;
      return route.fulfill({ headers, json });
    }
    if (
      url.origin === local.origin &&
      req.method() === "GET" &&
      !url.pathname.startsWith("/api/")
    ) {
      return route.continue();
    }
    return route.abort();
  });
  await context.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("Synthetic storage policy", "SecurityError");
      },
    });
  });
  const button = (page, name) =>
    page.getByRole("button", { name, exact: true });
  const visible = (locator) => locator.waitFor({ state: "visible" });
  const reconnect = (page) =>
    page.evaluate(() => window.dispatchEvent(new Event("online")));
  const request = (page, path) =>
    page.waitForRequest(
      (req) =>
        new URL(req.url()).pathname === path && req.method() !== "OPTIONS",
    );
  const response = (page, path) =>
    page.waitForResponse(
      (res) =>
        new URL(res.url()).pathname === path &&
        res.request().method() !== "OPTIONS",
    );
  let releaseLookup;
  try {
    const account = await context.newPage();
    await account.goto(origin + "/home");
    await account
      .getByTestId("ambu-bottom-navigation")
      .filter({ visible: true })
      .getByRole("tab", { name: /Indstillinger|Settings/ })
      .click();
    const verified = account.getByText("Adgang bekræftet", { exact: true });
    const unavailable = account.getByText(
      "Adgang kunne ikke kontrolleres online",
      { exact: true },
    );
    await visible(verified);
    // Expire only the product entitlement. The Portal session itself is long lived.
    shortEntitlement = true;
    const renewed = response(account, sessionPath);
    await button(account, "Kontrollér adgang").click();
    assert.equal((await renewed).status(), 200);
    await visible(verified);
    shortEntitlement = false;
    portalDown = true;
    const expired = response(account, sessionPath);
    assert.equal((await expired).status(), 503);
    await visible(unavailable);
    assert.equal(await verified.count(), 0);
    portalDown = false;
    await reconnect(account);
    await visible(verified);

    const clinical = await context.newPage();
    const start = async () => {
      await button(clinical, "Start").click();
      await button(clinical, "Registrér Adrenalin").click();
      await visible(clinical.getByText("Adrenalin givet", { exact: true }));
    };
    await clinical.goto(origin + "/tools/assessment-tools/cardiac-resus");
    await start();
    // A failed refresh leaves an open emergency workspace accessible locally.
    portalDown = true;
    const failed = response(clinical, sessionPath);
    await reconnect(clinical);
    assert.equal((await failed).status(), 503);
    await visible(clinical.getByText("Adrenalin givet", { exact: true }));
    portalDown = false;
    identity = "synthetic-b";
    await reconnect(clinical);
    await visible(clinical.getByText("Ingen aktiv session", { exact: true }));
    assert.equal(
      await clinical.getByText("Adrenalin givet", { exact: true }).count(),
      0,
    );
    await button(clinical, "Tilbage til Hjertestop").click();
    await start();
    await account.bringToFront();
    const changed = response(account, sessionPath);
    await reconnect(account);
    await changed;
    // The new owner remounts the workspace, including the settings tab.
    await account
      .getByTestId("ambu-bottom-navigation")
      .filter({ visible: true })
      .getByRole("tab", { name: /Indstillinger|Settings/ })
      .click();
    await visible(verified);
    await button(account, "Log ud").click();
    // A successful Portal response already in flight must not override local logout.
    holdLookup = new Promise((resolve) => {
      releaseLookup = resolve;
    });
    const pending = request(clinical, sessionPath);
    const stale = response(clinical, sessionPath);
    await reconnect(clinical);
    await pending;
    await context.setOffline(true);
    assert.equal(await account.evaluate(() => navigator.onLine), false);
    await button(account, "Bekræft log ud").click();
    const signedOut = (page) => visible(button(page, "Log ind i AmbuAssist"));
    await Promise.all([signedOut(clinical), signedOut(account)]);
    assert.equal(
      await clinical.getByText("Adrenalin givet", { exact: true }).count(),
      0,
    );
    assert.equal(revocations, 0);
    const before = lookupCount;
    const revoked = context.waitForEvent(
      "response",
      (res) =>
        new URL(res.url()).pathname === logoutPath &&
        res.request().method() === "POST",
    );
    await context.setOffline(false);
    assert.equal((await revoked).status(), 204);
    releaseLookup();
    await (await stale).finished();
    for (const page of [account, clinical]) {
      await reconnect(page);
      await signedOut(page);
    }
    assert.equal(lookupCount, before);
    assert.ok(revocations > 0);
    assert.deepEqual(errors, []);
  } finally {
    releaseLookup?.();
    await context.close();
  }
}
