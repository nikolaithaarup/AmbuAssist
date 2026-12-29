import { z } from "zod";
import type { Branch } from "./directory";
import type { VoteChoice } from "./feedback";
import { hasActiveAmbuAssistEntitlement, type AuthState } from "../../auth/types";
import { isDemoCatalogue } from "./mode";

const feedbackIdentitySchema = z.strictObject({
  branchId: z.string().regex(/^(?!demo-)[a-z0-9][a-z0-9-]{0,127}$/),
  offerRevision: z.string().regex(/^[a-f0-9]{64}$/),
});
const responseSchema = z.strictObject({
  myVote: z.enum(["worked", "not-worked"]).nullable(),
  positiveCount: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
}).refine((value) => value.myVote !== "worked" || value.positiveCount > 0);
export type FeedbackIdentity = z.infer<typeof feedbackIdentitySchema>;
export type LiveFeedback = z.infer<typeof responseSchema>;

export const isLiveFeedbackEnabled = !isDemoCatalogue && process.env.EXPO_PUBLIC_CREW_PERKS_FEEDBACK === "1";

export function feedbackIdentity(branch: Branch): FeedbackIdentity | null {
  const result = feedbackIdentitySchema.safeParse({
    branchId: branch.id, offerRevision: branch.feedbackRevision,
  });
  return result.success ? result.data : null;
}

export function eligibleFeedbackAccount(state: AuthState, accessCheck: string): string | null {
  if (
    accessCheck !== "verified" || state.status !== "authorized" ||
    state.session.assurance !== "portal-session" ||
    !hasActiveAmbuAssistEntitlement(state.session)
  ) return null;
  return state.session.identity.id || null;
}

export function feedbackEndpoint(
  sessionUrl = process.env.EXPO_PUBLIC_PORTAL_SESSION_URL ?? "https://portal.synapsestudio.dk/api/auth/product-session",
): string | null {
  try {
    const url = new URL(sessionUrl);
    // Same existing Portal origin only, never an arbitrary credentialed URL.
    if (url.username || url.password || url.protocol !== "https:" ||
      !["portal.synapsestudio.dk", "portal-staging.synapsestudio.dk"].includes(url.hostname) ||
      url.port || url.pathname !== "/api/auth/product-session") return null;
    return new URL("/api/ambuassist/offer-feedback", url.origin).toString();
  } catch {
    return null;
  }
}

export function createFeedbackClient(endpoint: string, fetcher: typeof fetch = fetch) {
  // A caller cannot turn this helper into a credentialed request to another host.
  const allowed = ["https://portal.synapsestudio.dk/api/ambuassist/offer-feedback", "https://portal-staging.synapsestudio.dk/api/ambuassist/offer-feedback"];
  if (!allowed.includes(endpoint)) throw new Error("INVALID_FEEDBACK_ENDPOINT");
  return async (identity: FeedbackIdentity, signal: AbortSignal, vote?: VoteChoice): Promise<LiveFeedback> => {
    const validated = feedbackIdentitySchema.parse(identity);
    const target = new URL(endpoint);
    if (vote === undefined) {
      target.searchParams.set("branchId", validated.branchId);
      target.searchParams.set("offerRevision", validated.offerRevision);
    } else {
      z.enum(["worked", "not-worked"]).nullable().parse(vote);
    }
    const result = await fetcher(target.toString(), {
      method: vote === undefined ? "GET" : "POST", credentials: "include",
      cache: "no-store", redirect: "error", signal,
      headers: { Accept: "application/json", ...(vote === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(vote === undefined ? {} : { body: JSON.stringify({ ...validated, vote }) }),
    });
    if (!result.ok) throw new Error("FEEDBACK_UNAVAILABLE");
    return responseSchema.parse(await result.json());
  };
}
