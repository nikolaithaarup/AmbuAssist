const { configureCrewPerks } = require("./crewPerksBuild.cjs");
const published = require("../src/features/perks/published.json");

test.each([
  ["preview", "preview/crew-perks", "1", "0"],
  ["preview", "review/aa-2027-readiness", "0", "1"],
  ["preview", "review/aa-2027-readiness-copy", "0", "0"],
  ["production", "review/aa-2027-readiness", "0", "0"],
  ["production", "preview/crew-perks", "0", "0"],
  ["production", "main", "0", "0"],
])("isolates presenter and protected catalogue for %s / %s", (target, branch, presenter, review) => {
  const env = {
    VERCEL_ENV: target,
    VERCEL_GIT_COMMIT_REF: branch,
    EXPO_PUBLIC_CREW_PERKS_DEMO: "1",
    EXPO_PUBLIC_CREW_PERKS_REVIEW: "1",
  };
  configureCrewPerks(env, published);
  expect(env.EXPO_PUBLIC_CREW_PERKS_DEMO).toBe(presenter);
  expect(env.EXPO_PUBLIC_CREW_PERKS_REVIEW).toBe(review);
  expect(env.EXPO_PUBLIC_CREW_PERKS_FEEDBACK).not.toBe("1");
  if (presenter === "1" || review === "1") {
    env.EXPO_PUBLIC_CREW_PERKS_FEEDBACK = "1";
    configureCrewPerks(env, []);
    expect(env.EXPO_PUBLIC_CREW_PERKS_FEEDBACK).toBe("0");
    expect(() => configureCrewPerks(env, [{}])).toThrow("empty");
  }
});

const { configureReviewSession } = require("./crewPerksBuild.cjs");
const preview = {
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "review/aa-2027-readiness",
  VERCEL_PROJECT_ID: "prj_im7kCXg1SUIk7qhpMX201RK8aSjE",
  VERCEL_GIT_REPO_ID: "1191636874",
  VERCEL_GIT_COMMIT_SHA: "a".repeat(40),
  VERCEL_URL: "ambuassist-123abc456-nikolaithaarups-projects.vercel.app",
};

test("the test session is pinned to one deployment with no published offers, presenter or live feedback", () => {
  const env = { ...preview, EXPO_PUBLIC_BUILD_ID: "stale", EXPO_PUBLIC_CREW_PERKS_FEEDBACK: "1" };
  configureCrewPerks(env, []);
  configureReviewSession(env);
  expect(env.EXPO_PUBLIC_AA_REVIEW_ORIGIN).toBe("https://" + preview.VERCEL_URL);
  expect(env.EXPO_PUBLIC_BUILD_ID).toBe(preview.VERCEL_GIT_COMMIT_SHA);
  expect(env.EXPO_PUBLIC_CREW_PERKS_FEEDBACK).toBe("0");
  expect(env.EXPO_PUBLIC_CREW_PERKS_DEMO).toBe("0");
});

test.each([
  ["VERCEL_ENV", "production"], ["VERCEL_ENV", ""], ["VERCEL_GIT_COMMIT_REF", "main"],
  ["VERCEL_GIT_COMMIT_REF", "preview/crew-perks"], ["VERCEL_PROJECT_ID", "other"],
  ["VERCEL_GIT_REPO_ID", "fork"], ["VERCEL_GIT_COMMIT_SHA", ""],
  ["VERCEL_URL", "ambuassist.synapsestudio.dk"], ["VERCEL_URL", preview.VERCEL_URL + ".example.org"],
  ["EXPO_PUBLIC_CREW_PERKS_DEMO", "1"], ["EXPO_PUBLIC_CREW_PERKS_REVIEW", "0"],
  ["EXPO_PUBLIC_CREW_PERKS_FEEDBACK", "1"],
])("does not grant a test session with %s=%s, including stale flags", (key, value) => {
  const env = { ...preview, EXPO_PUBLIC_AA_REVIEW_ORIGIN: "https://stale.example.org" };
  configureCrewPerks(env, []);
  env[key] = value;
  configureReviewSession(env);
  expect(env.EXPO_PUBLIC_AA_REVIEW_ORIGIN).toBe("");
});
