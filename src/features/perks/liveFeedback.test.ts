import {
  createFeedbackClient, eligibleFeedbackAccount, feedbackEndpoint, feedbackIdentity,
} from "./liveFeedback";
import { offlineAmbuAssistSession, type AmbuAssistSession } from "../../auth/types";
import type { Branch } from "./directory";

const revision = "a".repeat(64);
const branch: Branch = {
  id: "fixture-branch", area: "rh", address: "Test", offer: "Kaffe", scope: "Kaffe",
  purchase: "Butik", instructions: "Vis ID", feedbackRevision: revision,
};
const identity = { branchId: branch.id, offerRevision: revision };
const endpoint = "https://portal-staging.synapsestudio.dk/api/ambuassist/offer-feedback";
const session: AmbuAssistSession = {
  identity: { id: "fixture-user", email: "fixture@example.test", emailVerified: true },
  entitlements: { ambuassist: { granted: true } }, assurance: "portal-session",
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
};

test("only verified active Portal sessions and canonical offer revisions qualify", () => {
  expect(eligibleFeedbackAccount({ status: "authorized", session }, "verified")).toBe("fixture-user");
  expect(eligibleFeedbackAccount({ status: "authorized", session }, "checking")).toBeNull();
  expect(eligibleFeedbackAccount({ status: "authorized", session: offlineAmbuAssistSession() }, "verified")).toBeNull();
  expect(eligibleFeedbackAccount({ status: "authorized", session: { ...session, assurance: "legacy-native-profile" } }, "verified")).toBeNull();
  expect(eligibleFeedbackAccount({ status: "authorized", session: { ...session, expiresAt: "2000-01-01" } }, "verified")).toBeNull();
  expect(eligibleFeedbackAccount({ status: "unauthenticated" }, "verified")).toBeNull();
  expect(feedbackIdentity(branch)).toEqual(identity);
  expect(feedbackIdentity({ ...branch, id: "demo-branch" })).toBeNull();
  expect(feedbackIdentity({ ...branch, feedbackRevision: undefined })).toBeNull();
});

test("credentialed endpoints are limited to known Portal origins", () => {
  expect(feedbackEndpoint("https://portal-staging.synapsestudio.dk/api/auth/product-session")).toBe(endpoint);
  expect(feedbackEndpoint("https://unrelated.example.test/api/auth/product-session")).toBeNull();
  expect(feedbackEndpoint("https://user@portal.synapsestudio.dk/api/auth/product-session")).toBeNull();
  expect(feedbackEndpoint("http://portal.synapsestudio.dk/api/auth/product-session")).toBeNull();
  expect(() => createFeedbackClient("https://unrelated.example.test/api/ambuassist/offer-feedback")).toThrow();
});

test("reads and explicit desired-state writes omit user identity and forbid redirects", async () => {
  const mockFetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ myVote: "worked", positiveCount: 1 }) });
  const client = createFeedbackClient(endpoint, mockFetch as unknown as typeof fetch);
  const signal = new AbortController().signal;
  expect(await client(identity, signal)).toEqual({ myVote: "worked", positiveCount: 1 });
  const [getUrl, getOptions] = mockFetch.mock.calls[0];
  expect(new URL(getUrl).searchParams.get("branchId")).toBe(branch.id);
  expect(new URL(getUrl).searchParams.get("offerRevision")).toBe(revision);
  expect(getOptions).toMatchObject({ method: "GET", credentials: "include", cache: "no-store", redirect: "error", signal });
  expect(getOptions.body).toBeUndefined();
  await client(identity, signal, null);
  const [postUrl, postOptions] = mockFetch.mock.calls[1];
  expect(postUrl).toBe(endpoint);
  expect(JSON.parse(postOptions.body)).toEqual({ ...identity, vote: null });
});

test("server rejects or malformed/private response never becomes a fake count", async () => {
  const mockFetch = jest.fn();
  const client = createFeedbackClient(endpoint, mockFetch as unknown as typeof fetch);
  const signal = new AbortController().signal;
  mockFetch.mockResolvedValueOnce({ ok: false, status: 404 });
  await expect(client(identity, signal)).rejects.toThrow("FEEDBACK_UNAVAILABLE");
  mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ myVote: null, positiveCount: 3, negativeCount: 2 }) });
  await expect(client(identity, signal)).rejects.toThrow();
  mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ myVote: "worked", positiveCount: 0 }) });
  await expect(client(identity, signal)).rejects.toThrow();
});
