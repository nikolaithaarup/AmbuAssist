import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { catalogueSchema, copenhagenDay, isApproved, isActive, type Branch } from "../src/features/perks/directory";

// Material offer terms define an immutable revision. Translation and operational
// details such as hours or last confirmation don't reset feedback.
export function feedbackRevision(branch: Branch): string {
  return createHash("sha256").update(JSON.stringify([
    "crew-perks-offer-v1", branch.id, branch.area, branch.address,
    branch.offer, branch.scope, branch.instructions, branch.purchase,
    branch.restrictions ?? null, branch.startsOn ?? null, branch.endsOn ?? null,
  ])).digest("hex");
}

export function assignFeedbackRevision<T extends Branch>(branch: T): T & { feedbackRevision: string } {
  return { ...branch, feedbackRevision: feedbackRevision(branch) };
}

export function feedbackManifest(input: unknown, today = copenhagenDay()) {
  const validated = catalogueSchema.parse(input);
  const rows = validated.flatMap((shop) => shop.branches.flatMap((branch) => {
    if (!isApproved(branch)) throw new Error("Unapproved branch in feedback catalogue.");
    if (branch.status !== "confirmed" || !branch.feedbackRevision) return []; // old published rows are not opted in
    if (branch.feedbackRevision !== feedbackRevision(branch)) throw new Error("Feedback revision is inconsistent with approved terms.");
    if (!isActive(branch, today)) return [];
    return [{
      branchId: branch.id,
      offerRevision: branch.feedbackRevision,
      label: shop.name + " · " + branch.address,
      ...(branch.confirmedOn ? { confirmedOn: branch.confirmedOn } : {}),
      ...(branch.startsOn ? { startsOn: branch.startsOn } : {}),
      ...(branch.endsOn ? { endsOn: branch.endsOn } : {}),
    }];
  }));
  if (rows.length > 200 || rows.some((row) => row.branchId.length > 128 || row.label.length > 240) ||
    JSON.stringify(rows).length > 65_536) throw new Error("Feedback manifest exceeds Portal limits.");
  return rows;
}

if (require.main === module) {
  const catalogue = JSON.parse(readFileSync(resolve("src/features/perks/published.json"), "utf8"));
  const rows = feedbackManifest(catalogue);
  // Generate only from the published catalogue; do not copy private work files.
  if (process.argv.includes("--validate")) console.log("Validated feedback revisions for " + rows.length + " active offers.");
  else console.log(JSON.stringify(rows));
}
