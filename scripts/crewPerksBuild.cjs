// Keep the public presenter separate from the signed-in, fixture-only review.
// Vercel decides these flags from deployment metadata, never URL parameters.
function configureCrewPerks(env, published) {
  const preview = env.VERCEL_ENV === "preview";
  const branch = env.VERCEL_GIT_COMMIT_REF;
  if (env.VERCEL_ENV) {
    env.EXPO_PUBLIC_CREW_PERKS_DEMO = preview && branch === "preview/crew-perks" ? "1" : "0";
    env.EXPO_PUBLIC_CREW_PERKS_REVIEW = preview && branch === "review/aa-2027-readiness" ? "1" : "0";
  } else if (env.GITHUB_ACTIONS === "true" && env.GITHUB_REF_NAME === "preview/crew-perks") {
    env.EXPO_PUBLIC_CREW_PERKS_DEMO = "1";
  }
  if (env.EXPO_PUBLIC_CREW_PERKS_DEMO === "1" || env.EXPO_PUBLIC_CREW_PERKS_REVIEW === "1") {
    env.EXPO_PUBLIC_CREW_PERKS_FEEDBACK = "0";
    if (!Array.isArray(published) || published.length) {
      throw new Error("Keep published.json empty in a fictional crew perks preview.");
    }
  }
}

module.exports = { configureCrewPerks };
