import { hasActiveAmbuAssistEntitlement } from "./types";
import { isReviewTool, reviewDuration, reviewSession } from "./reviewSession";

const origin = "https://ambuassist-123abc456-nikolaithaarups-projects.vercel.app";
const buildId = "a".repeat(40);
const env = {
  EXPO_PUBLIC_AA_REVIEW_ORIGIN: origin,
  EXPO_PUBLIC_BUILD_ID: buildId,
  EXPO_PUBLIC_CREW_PERKS_DEMO: "0",
  EXPO_PUBLIC_CREW_PERKS_REVIEW: "1",
  EXPO_PUBLIC_CREW_PERKS_FEEDBACK: "0",
};
const saved = new Map(["location", "navigator", "fetch"].map((key) => [key, Object.getOwnPropertyDescriptor(global, key)]));
function replace(key, value) {
  Object.defineProperty(global, key, { configurable: true, writable: true, value });
}
function load(flags = {}) {
  jest.replaceProperty(process, "env", { ...process.env, ...env, ...flags });
  let review;
  jest.isolateModules(() => { review = require("./reviewSession"); });
  return review;
}

beforeEach(() => {
  replace("navigator", { onLine: true });
  replace("location", new URL(origin));
  replace("fetch", jest.fn());
});
afterEach(() => {
  jest.restoreAllMocks();
  for (const [key, descriptor] of saved) {
    if (descriptor) Object.defineProperty(global, key, descriptor);
    else delete global[key];
  }
});

test("only the two test tools and branch details are available, without entitlements", () => {
  const start = Date.now();
  const session = reviewSession();
  expect(Date.parse(session.expiresAt)).toBeGreaterThanOrEqual(start + reviewDuration);
  expect(Date.parse(session.expiresAt)).toBeLessThanOrEqual(Date.now() + 30 * 60_000);
  expect(session.assurance).toBe("review");
  expect(session.entitlements).toEqual({});
  expect(hasActiveAmbuAssistEntitlement(session)).toBe(false);
  for (const tool of ["crew-perks", "crew-perk", "destination"]) expect(isReviewTool("/tools/" + tool)).toBe(true);
  for (const path of ["/tools/destination/test", "/crew-demo", "/tools/contact", "/tools/trombolysis"]) {
    expect(isReviewTool(path)).toBe(false);
  }
});

test.each([
  { EXPO_PUBLIC_CREW_PERKS_REVIEW: "0" }, { EXPO_PUBLIC_CREW_PERKS_DEMO: "1" },
  { EXPO_PUBLIC_AA_REVIEW_ORIGIN: "" }, { EXPO_PUBLIC_CREW_PERKS_FEEDBACK: "1" },
  { EXPO_PUBLIC_BUILD_ID: "stale" },
])("cannot start from unrelated build configuration %j", async (flags) => {
  await expect(load(flags).verifyReviewDeployment()).resolves.toBe(false);
  expect(global.fetch).not.toHaveBeenCalled();
});

test("wrong host, production, offline and unprotected HTTP cannot request a session", async () => {
  const { verifyReviewDeployment } = load();
  for (const host of ["https://ambuassist.synapsestudio.dk", origin + ".example.org", origin.replace("https:", "http:")]) {
    replace("location", new URL(host));
    await expect(verifyReviewDeployment()).resolves.toBe(false);
  }
  replace("location", new URL(origin));
  replace("navigator", { onLine: false });
  await expect(verifyReviewDeployment()).resolves.toBe(false);
  expect(global.fetch).not.toHaveBeenCalled();
});

test("requires a fresh same-origin deployment response for the matching SHA", async () => {
  const { verifyReviewDeployment } = load();
  const valid = { ok: true, headers: { get: () => "application/json" }, json: async () => ({ buildId }) };
  for (const patch of [
    { ok: false }, { redirected: true }, { headers: { get: () => "text/html" } },
    { json: async () => ({ buildId: "stale" }) },
  ]) {
    global.fetch.mockResolvedValueOnce({ ...valid, ...patch });
    await expect(verifyReviewDeployment()).resolves.toBe(false);
  }
  global.fetch.mockRejectedValueOnce(new Error("offline"));
  await expect(verifyReviewDeployment()).resolves.toBe(false);
  global.fetch.mockResolvedValueOnce(valid);
  await expect(verifyReviewDeployment()).resolves.toBe(true);
  expect(global.fetch).toHaveBeenLastCalledWith("/version.json", expect.objectContaining({
    credentials: "same-origin", mode: "same-origin", redirect: "error", cache: "no-store",
  }));
});
