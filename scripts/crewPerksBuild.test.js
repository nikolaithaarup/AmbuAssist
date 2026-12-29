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
