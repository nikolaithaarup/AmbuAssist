import { demoBusinesses } from "./demo";

export type Vote = "worked" | "not-worked";
export type VoteChoice = Vote | null;
export type VoteCounts = Readonly<{ positive: number; negative: number }>;

export function nextVote(previous: VoteChoice, pressed: Vote): VoteChoice {
  return previous === pressed ? null : pressed;
}

// Reusable transaction calculation, not a persistence implementation. A future
// server must independently read the previous vote and counts in a transaction.
export function replaceVote(
  counts: VoteCounts,
  previous: VoteChoice,
  desired: VoteChoice,
): VoteCounts {
  const positive = counts.positive - Number(previous === "worked") + Number(desired === "worked");
  const negative =
    counts.negative - Number(previous === "not-worked") + Number(desired === "not-worked");
  if (
    ![counts.positive, counts.negative, positive, negative].every(
      (count) => Number.isSafeInteger(count) && count >= 0,
    ) ||
    (previous === "worked" && counts.positive === 0) ||
    (previous === "not-worked" && counts.negative === 0)
  ) {
    throw new Error("Invalid feedback counts");
  }
  return { positive, negative };
}

export function visibleFeedback(counts: VoteCounts, myVote: VoteChoice) {
  // A shared response must not expose the negative count or other voters.
  return { positiveCount: counts.positive, myVote };
}

export function privateReviewSummary(counts: VoteCounts) {
  return { negativeCount: counts.negative, needsReview: counts.negative > 0 };
}

// Demo-only revision and allowlist. Text translations never participate in a
// key and changing a fictional offer's terms calls for a new revision.
const DEMO_REVISION = "demo-v1";
const demoBranches = new Set(demoBusinesses("da").flatMap((shop) => shop.branches.map(({ id }) => id)));
export const isFictionalOffer = (branchId: string) => demoBranches.has(branchId);
const keyFor = (branchId: string) => DEMO_REVISION + ":" + branchId;

export type DemoVotes = ReadonlyMap<string, Vote>;
export const emptyDemoVotes: DemoVotes = new Map();

export function demoVote(votes: DemoVotes, branchId: string): VoteChoice {
  return isFictionalOffer(branchId) ? votes.get(keyFor(branchId)) ?? null : null;
}

export function toggleDemoVote(votes: DemoVotes, branchId: string, pressed: Vote): DemoVotes {
  if (!isFictionalOffer(branchId)) return votes;
  const key = keyFor(branchId);
  const desired = nextVote(demoVote(votes, branchId), pressed);
  const copy = new Map(votes);
  if (desired === null) copy.delete(key);
  else copy.set(key, desired);
  return copy;
}

export function demoFeedback(votes: DemoVotes, branchId: string) {
  const myVote = demoVote(votes, branchId);
  return visibleFeedback(replaceVote({ positive: 0, negative: 0 }, null, myVote), myVote);
}
