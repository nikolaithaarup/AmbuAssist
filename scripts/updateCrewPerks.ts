import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import { assignFeedbackRevision } from "./crewPerksFeedbackManifest";
import { catalogueSchema, copenhagenDay, isActive, isApproved, isUpcoming } from "../src/features/perks/directory";

const update = z.strictObject({
  format: z.literal("ambuassist-perks-updates-v1"),
  upserts: catalogueSchema,
});

// Never use the active-only view as the baseline. A time window is not a deletion.
function baseline(input: unknown) {
  const result = catalogueSchema.safeParse(input);
  if (!result.success || !result.data.every((shop) => shop.branches.every(isApproved))) {
    throw new Error("Invalid existing catalogue. Review it before applying changes.");
  }
  return result.data;
}

export function mergePerks(current: unknown, changes: unknown, today = copenhagenDay()) {
  const shops = baseline(current);
  const parsed = update.safeParse(changes);
  if (!parsed.success || !parsed.data.upserts.length) throw new Error("Invalid or empty update file.");

  for (const approved of parsed.data.upserts) {
    const next = { ...approved, branches: approved.branches.map((branch) =>
      branch.status === "confirmed" ? assignFeedbackRevision(branch) : branch,
    ) };
    if (!next.branches.every((b) => isActive(b, today) || isUpcoming(b, today))) {
      throw new Error("Every update must have approved evidence and be active or an explicitly confirmed upcoming offer.");
    }
    const existing = shops.find((shop) => shop.id === next.id);
    if (!existing) {
      shops.push(next);
      continue;
    }
    const incoming = new Map(next.branches.map((b) => [b.id, b]));
    const sharedChanged =
      existing.name !== next.name ||
      existing.website !== next.website ||
      existing.categories.join() !== next.categories.join();
    if (sharedChanged && existing.branches.some((b) => !incoming.has(b.id))) {
      throw new Error("A change to shared details requires review of all branches of that business.");
    }
    const merged = new Map(existing.branches.map((b) => [b.id, b]));
    for (const [id, branch] of incoming) merged.set(id, branch);
    shops[shops.indexOf(existing)] = { ...next, branches: [...merged.values()] };
  }
  // Also catches a branch moved between businesses or an ID reused at a different level.
  return baseline(shops);
}

export function withdrawPerk(current: unknown, branchId: string) {
  const shops = baseline(current);
  const shop = shops.find((s) => s.branches.some((b) => b.id === branchId));
  if (!shop) throw new Error("Unknown branch ID.");
  shop.branches = shop.branches.filter((b) => b.id !== branchId);
  return shops.filter((s) => s.branches.length);
}

function main(args: string[]) {
  const write = args.at(-1) === "--write";
  if (write) args.pop();
  const withdraw = args[0] === "--withdraw";
  if (args.length !== (withdraw ? 2 : 1) || (!withdraw && args[0].startsWith("-"))) {
    throw new Error("npm run perks:update -- <updates.json | --withdraw branch-id> [--write]");
  }
  const file = resolve(__dirname, "../src/features/perks/published.json");
  const original = readFileSync(file, "utf8");
  const current = JSON.parse(original);
  const next = withdraw
    ? withdrawPerk(current, args[1])
    : mergePerks(current, JSON.parse(readFileSync(args[0], "utf8")));
  const count = next.reduce((n, s) => n + s.branches.length, 0);
  console.log(`Result: ${next.length} businesses, ${count} branches.`);
  if (!write) return console.log("Dry run. Add --write to update the local file.");
  if (readFileSync(file, "utf8") !== original) throw new Error("Catalogue changed. Review again.");
  const tmp = file + "." + process.pid + ".tmp";
  writeFileSync(tmp, JSON.stringify(next, null, 2) + "\n", { flag: "wx" });
  renameSync(tmp, file);
  console.log("Updated locally. Check git diff before sharing.");
}

if (require.main === module) main(process.argv.slice(2));
