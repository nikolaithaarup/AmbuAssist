import type { AmbuAssistSession } from "./types";

const reviewOrigin = process.env.EXPO_PUBLIC_AA_REVIEW_ORIGIN;
const buildId = process.env.EXPO_PUBLIC_BUILD_ID;
export const isReviewBuild = !!reviewOrigin &&
  process.env.EXPO_PUBLIC_CREW_PERKS_REVIEW === "1" &&
  process.env.EXPO_PUBLIC_CREW_PERKS_DEMO === "0" &&
  process.env.EXPO_PUBLIC_CREW_PERKS_FEEDBACK === "0";

export const reviewDuration = 30 * 60_000;

export function isReviewTool(path: string) {
  return path === "/tools/crew-perks" || path === "/tools/crew-perk" || path === "/tools/destination";
}

// Vercel Authentication protects both the initial page and this same-origin
// check. A redirected sign-in page, stale export or offline cache cannot start
// the simulator. No credentials or authorization claims are minted here.
export async function verifyReviewDeployment(): Promise<boolean> {
  if (!isReviewBuild || !buildId || !/^[a-f0-9]{40}$/.test(buildId) ||
      typeof window === "undefined" || window.location.origin !== reviewOrigin ||
      window.location.protocol !== "https:" || !navigator.onLine) return false;
  try {
    const response = await fetch("/version.json", {
      credentials: "same-origin", mode: "same-origin", redirect: "error", cache: "no-store",
      headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000),
    });
    if (!response.ok || response.redirected || !response.headers.get("content-type")?.startsWith("application/json")) return false;
    return (await response.json())?.buildId === buildId;
  } catch {
    return false;
  }
}

export function reviewSession(): AmbuAssistSession {
  return {
    assurance: "review",
    expiresAt: new Date(Date.now() + reviewDuration).toISOString(),
    identity: { id: "local-review", email: "", emailVerified: false },
    entitlements: {},
  };
}
