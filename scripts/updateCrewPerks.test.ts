import { mergePerks, withdrawPerk } from "./updateCrewPerks";
import { assignFeedbackRevision } from "./crewPerksFeedbackManifest";
import { readPublished } from "../src/features/perks/directory";

const branch = {
  id: "north",
  area: "rh",
  address: "Testgade 2",
  status: "confirmed",
  listingApproved: true,
  verified: true,
  approved: true,
  offer: "Kaffe",
  scope: "Sort kaffe",
  purchase: "I butikken",
  instructions: "Vis ID",
};
const shop = { id: "a", name: "Teststed", categories: ["coffee"], branches: [branch] };
const sibling = { ...branch, id: "south", instructions: "Kom i uniform" };
const other = { ...shop, id: "b", name: "Teststed B", branches: [{ ...branch, id: "b-1" }] };
const current = [{ ...shop, branches: [branch, sibling] }, other];
const changes = (...upserts: unknown[]) => ({ format: "ambuassist-perks-updates-v1", upserts });
const patch = (fields: object) => changes({ ...shop, branches: [{ ...branch, ...fields }] });
const today = "2028-04-04";

test("partial corrections preserve every other branch, business, and stable ID", () => {
  const update = patch({ offer: "Te" });
  const result = mergePerks(current, update, today);
  expect(result).toEqual([{ ...shop, branches: [assignFeedbackRevision({ ...branch, offer: "Te" } as Parameters<typeof assignFeedbackRevision>[0]), sibling] }, other]);
  expect(mergePerks(result, update, today)).toEqual(result);
  expect(current[0].branches[0].offer).toBe("Kaffe");
});

test("inserts a branch and a shop without dropping past offers from the source", () => {
  const old = { ...branch, endsOn: "2027-01-01" };
  const result = mergePerks(
    [{ ...shop, branches: [old] }],
    changes({ ...shop, branches: [sibling] }, other),
    today,
  );
  expect(result[0].branches).toEqual([old, assignFeedbackRevision(sibling as Parameters<typeof assignFeedbackRevision>[0])]);
  expect(readPublished(result, today)).toEqual([{ ...shop, branches: [assignFeedbackRevision(sibling as Parameters<typeof assignFeedbackRevision>[0])] }, { ...other, branches: other.branches.map((b) => assignFeedbackRevision(b as Parameters<typeof assignFeedbackRevision>[0])) }]);
});

test.each([
  changes(),
  [],
  { format: "ambuassist-perks-private-v1", businesses: current },
  { ...changes(shop), withdrawals: ["south"] },
  changes(shop, shop),
  changes({ ...shop, id: "another" }),
  changes({ ...shop, id: "south" }),
  changes({ ...shop, website: "https://example.invalid" }),
  changes({ ...shop, name: "Nyt navn" }),
  patch({ status: "pending" }),
  patch({ approved: false }),
  patch({ verified: false }),
  patch({ listingApproved: false }),
  patch({ startsOn: "2028-04-05", endsOn: "2028-04-04" }),
  patch({ endsOn: "2028-04-03" }),
  patch({ sourceRef: "internal" }),
  patch({ notes: "private" }),
])("rejects unsafe updates %#", (update) => {
  expect(() => mergePerks(current, update, today)).toThrow();
});

test("an approved future merchant offer is stored but remains inactive until its start date", () => {
  const result = mergePerks(current, patch({ startsOn: "2028-04-05" }), today);
  expect(readPublished(result, today).flatMap(s => s.branches).map(b => b.id)).not.toContain(branch.id);
  expect(readPublished(result, today, true).flatMap(s => s.branches).map(b => b.id)).toContain(branch.id);
  expect(readPublished(result, "2028-04-05").flatMap(s => s.branches).map(b => b.id)).toContain(branch.id);
});

test("a broken baseline cannot be mistaken for an empty catalogue", () => {
  for (const invalid of [null, [...current, shop], [{ ...shop, notes: "private" }]]) {
    expect(() => mergePerks(invalid, changes(shop), today)).toThrow();
    expect(() => withdrawPerk(invalid, "north")).toThrow();
  }
});

test("only explicit withdrawals remove a branch and the last one removes its business", () => {
  const first = withdrawPerk(current, "south");
  expect(first).toEqual([shop, other]);
  expect(withdrawPerk(first, "north")).toEqual([other]);
  expect(() => withdrawPerk(current, "a")).toThrow();
  expect(() => withdrawPerk(current, "unknown")).toThrow();
});

describe("firsthand branch observations", () => {
  const observed = {
    ...branch,
    status: "crew-experienced",
    evidence: "repeated-firsthand",
    editorialListingApproved: true,
    listingApproved: false,
    verified: false,
    instructions: "Erfaret af ambulancepersonale – skriftlig bekræftelse afventes. Spørg personalet inden køb.",
  };
  test("an explicitly reviewed observation stays separate and receives no live feedback revision", () => {
    const result = mergePerks([], patch(observed), today);
    expect(result[0].branches).toEqual([observed]);
    expect(mergePerks(result, patch(observed), today)).toEqual(result);
    expect(withdrawPerk(result, observed.id)).toEqual([]);
  });

  test.each([
    { evidence: undefined }, { evidence: "hearsay" }, { approved: false },
    { editorialListingApproved: false }, { editorialListingApproved: undefined },
    { verified: true }, { listingApproved: true }, { confirmedOn: today },
    { feedbackRevision: "0".repeat(64) }, { instructions: "Vis ID" },
    { status: "pending" }, { status: "confirmed" }, { status: "withdrawn" },
    { startsOn: "2028-04-05" }, { endsOn: "2028-04-03" }, { contact: "private" },
  ])("rejects ambiguous, unapproved and inactive observations %#", (fields) => {
    const change = patch({ ...observed, ...fields });
    expect(() => mergePerks([], change, today)).toThrow();
    expect(readPublished(change.upserts, today)).toEqual([]);
  });
});

describe("separately approved crew reports", () => {
  const reported = {
    ...branch,
    status: "crew-reported",
    evidence: "colleague-report",
    editorialListingApproved: true,
    listingApproved: false,
    verified: false,
    instructions: "Oplyst af ambulancepersonale – skriftlig bekræftelse afventes. Spørg personalet inden køb.",
  };
  test("a reviewed colleague report is visible with its own status, never as merchant confirmation", () => {
    const result = mergePerks([], patch(reported), today);
    expect(result[0].branches).toEqual([reported]);
    expect(readPublished(result, today)[0].branches[0]).toMatchObject({
      status: "crew-reported", verified: false, listingApproved: false,
    });
    expect(mergePerks(result, patch(reported), today)).toEqual(result);
    expect(withdrawPerk(result, reported.id)).toEqual([]);
  });
  test.each([
    { evidence: "hearsay" }, { evidence: "repeated-firsthand" }, { editorialListingApproved: false },
    { editorialListingApproved: undefined }, { approved: false }, { verified: true },
    { listingApproved: true }, { confirmedOn: today }, { feedbackRevision: "0".repeat(64) },
    { instructions: "Vis ID" }, { status: "pending" }, { startsOn: "2028-04-05" },
    { privateSource: "example" },
  ])("rejects improperly approved or misleading crew reports %#", fields => {
    const change = patch({ ...reported, ...fields });
    expect(() => mergePerks([], change, today)).toThrow();
    expect(readPublished(change.upserts, today)).toEqual([]);
  });
});

test("release updates are idempotent and observations are never exported as merchant feedback", () => {
  const { feedbackManifest } = require("./crewPerksFeedbackManifest");
  const published = require("../src/features/perks/published.json");
  const update = changes(...published);
  expect(mergePerks(published, update, "2027-01-02")).toEqual(published);
  expect(feedbackManifest(published, "2026-12-29").map((row: { branchId: string }) => row.branchId))
    .toEqual(["nims-ballerup", "kenneths-ballerup", "kenneths-roedovre"]);
  expect(feedbackManifest(published, "2027-01-01").map((row: { branchId: string }) => row.branchId))
    .toEqual(["nims-ballerup", "kenneths-ballerup", "kenneths-roedovre", "siesta-herlev", "siesta-glostrup"]);
  expect(feedbackManifest(published, "2027-01-02").map((row: { branchId: string }) => row.branchId))
    .toEqual(["nims-ballerup", "kenneths-ballerup", "kenneths-roedovre", "siesta-herlev", "siesta-glostrup", "hilleroed-smoerrebroed-frederiksvaerksgade", "7eleven-hilleroed-hospital"]);
});
