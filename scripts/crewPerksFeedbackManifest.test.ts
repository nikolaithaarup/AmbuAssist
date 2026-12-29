import { assignFeedbackRevision, feedbackRevision, feedbackManifest } from "./crewPerksFeedbackManifest";

const branch = {
  id: "fixture-branch", area: "rh", address: "Testgade 2", status: "confirmed",
  listingApproved: true, verified: true, approved: true, offer: "Kaffe",
  scope: "Sort kaffe", purchase: "I butikken", instructions: "Vis ID",
} as const;
const shop = { id: "fixture", name: "Teststed", categories: ["coffee"], branches: [branch] };
const today = "2026-12-29";

test("material offer terms change the revision, metadata does not", () => {
  expect(feedbackRevision(branch)).toMatch(/^[a-f0-9]{64}$/);
  expect(feedbackRevision({ ...branch, offer: "Te" })).not.toBe(feedbackRevision(branch));
  expect(feedbackRevision({ ...branch, restrictions: "Kun kaffe" })).not.toBe(feedbackRevision(branch));
  expect(feedbackRevision({ ...branch, hours: "08-16", confirmedOn: "2026-12-29" })).toBe(feedbackRevision(branch));
  expect(feedbackRevision({ ...branch, id: "fixture-b" })).not.toBe(feedbackRevision(branch));
});
test("manifest only exports approved, active and validated revisions", () => {
  expect(feedbackManifest([shop], today)).toEqual([]);
  const opted = assignFeedbackRevision(branch);
  expect(feedbackManifest([{ ...shop, branches: [opted] }], today)).toEqual([{
    branchId: branch.id, offerRevision: opted.feedbackRevision, label: "Teststed · Testgade 2",
  }]);
  expect(() => feedbackManifest([{ ...shop, branches: [{ ...opted, offer: "Changed" }] }], today)).toThrow();
  expect(() => feedbackManifest([{ ...shop, branches: [{ ...opted, approved: false }] }], today)).toThrow();
  const expired = assignFeedbackRevision({ ...branch, endsOn: "2026-12-28" });
  expect(feedbackManifest([{ ...shop, branches: [expired] }], today)).toEqual([]);
});
