import {
  demoFeedback,
  emptyDemoVotes,
  nextVote,
  privateReviewSummary,
  replaceVote,
  toggleDemoVote,
  visibleFeedback,
} from "./feedback";

describe("crew offer feedback", () => {
  const ballerup = "demo-branch-ballerup";
  const rh = "demo-branch-rh";

  test("a single choice can be added, changed, or removed", () => {
    expect(nextVote(null, "worked")).toBe("worked");
    expect(nextVote("worked", "worked")).toBeNull();
    expect(nextVote("worked", "not-worked")).toBe("not-worked");
    expect(nextVote("not-worked", "not-worked")).toBeNull();
  });

  test("demo state belongs to a fictional branch, never another branch or real offer", () => {
    const one = toggleDemoVote(emptyDemoVotes, ballerup, "worked");
    expect(demoFeedback(one, ballerup)).toEqual({ myVote: "worked", positiveCount: 1 });
    expect(demoFeedback(one, rh)).toEqual({ myVote: null, positiveCount: 0 });
    const two = toggleDemoVote(one, rh, "not-worked");
    expect(demoFeedback(two, rh)).toEqual({ myVote: "not-worked", positiveCount: 0 });
    expect(demoFeedback(two, ballerup)).toEqual({ myVote: "worked", positiveCount: 1 });
    expect(demoFeedback(emptyDemoVotes, ballerup)).toEqual({ myVote: null, positiveCount: 0 });
    expect(toggleDemoVote(two, "real-branch", "worked")).toBe(two);
    expect(toggleDemoVote(two, "demo-branch-unknown", "worked")).toBe(two);
    expect(demoFeedback(toggleDemoVote(two, ballerup, "worked"), ballerup))
      .toEqual({ myVote: null, positiveCount: 0 });
    expect(demoFeedback(two, ballerup)).toEqual({ myVote: "worked", positiveCount: 1 });
  });

  test("transaction delta uses desired state, so retries cannot increment votes", () => {
    const counts = { positive: 2, negative: 1 };
    const newCounts = replaceVote(counts, null, "worked");
    expect(newCounts).toEqual({ positive: 3, negative: 1 });
    expect(replaceVote(newCounts, "worked", "worked")).toEqual(newCounts);
    const changed = replaceVote(newCounts, "worked", "not-worked");
    expect(changed).toEqual({ positive: 2, negative: 2 });
    expect(replaceVote(changed, "not-worked", null)).toEqual(counts);
    expect(() => replaceVote({ positive: 0, negative: 0 }, "worked", null)).toThrow();
    expect(() => replaceVote({ positive: 0, negative: 0 }, "worked", "worked")).toThrow();
  });

  test("shared counts do not expose negative feedback; private summary flags it", () => {
    const counts = { positive: 7, negative: 3 };
    expect(visibleFeedback(counts, "not-worked")).toEqual({ myVote: "not-worked", positiveCount: 7 });
    expect(privateReviewSummary(counts)).toEqual({ negativeCount: 3, needsReview: true });
    expect(privateReviewSummary({ positive: 7, negative: 0 }))
      .toEqual({ negativeCount: 0, needsReview: false });
  });
});
