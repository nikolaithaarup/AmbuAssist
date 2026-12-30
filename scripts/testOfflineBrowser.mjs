import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";

/** Install the real worker in a new loopback partition without opening any account.
 * Use a CSS document so no clinical or authentication code runs on this page. */
export async function testOfflineBrowser(browser, origin) {
  assert.equal(new URL(origin).hostname,"127.0.0.1");
  const context = await browser.newContext({serviceWorkers:"allow"});
  try {
    const page = await context.newPage();
    await page.goto(origin+"/watch.css");
    const entry = (await readdir("dist/_expo/static/js/web")).find(name=>name.endsWith(".js"));
    assert.ok(entry);
    const asset = "/_expo/static/js/web/"+entry;
    await page.evaluate(async () => {
      await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:10000});
    const snapshot = await page.evaluate(async path=>{
      for (const url of [path,"/tools/assessment-tools/news2","/version.json","/api/auth/product-session"]) {
        await (await fetch(url)).arrayBuffer();
      }
      return Promise.all((await caches.keys()).map(async key =>
        (await (await caches.open(key)).keys()).map(q=>new URL(q.url).pathname)
      ));
    }, asset);
    assert.deepEqual(snapshot.flat(),[asset]);
    await context.setOffline(true);
    assert.equal(await page.evaluate(async path=>(await fetch(path)).ok,asset),true);
    const cold = await context.newPage();
    await assert.rejects(cold.goto(origin+"/tools/assessment-tools/news2",{timeout:10000}), /INTERNET_DISCONNECTED|ERR_FAILED|ERR_NETWORK/);
    await context.setOffline(false);
    assert.equal(await page.evaluate(async()=> (await fetch("/tools/assessment-tools/news2")).ok),true);
    console.log("Active worker caches only static assets and cold navigation stays unavailable offline.");
  } finally { await context.close(); }
}
