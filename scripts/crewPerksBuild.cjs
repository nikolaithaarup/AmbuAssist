// Keep the public presenter separate from the protected, fixture-only review.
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

// An isolated simulator is available only through the immutable URL of this
// protected preview project. No URL parameter, token or Portal setting enables it.
function configureReviewSession(env) {
  env.EXPO_PUBLIC_AA_REVIEW_ORIGIN = "";
  if (env.VERCEL_ENV !== "preview" ||
      env.VERCEL_GIT_COMMIT_REF !== "review/aa-2027-readiness" ||
      env.VERCEL_PROJECT_ID !== "prj_im7kCXg1SUIk7qhpMX201RK8aSjE" ||
      env.VERCEL_GIT_REPO_ID !== "1191636874" ||
      !/^[a-f0-9]{40}$/.test(env.VERCEL_GIT_COMMIT_SHA || "") ||
      !/^ambuassist-[a-z0-9]+-nikolaithaarups-projects\.vercel\.app$/.test(env.VERCEL_URL || "") ||
      env.EXPO_PUBLIC_CREW_PERKS_REVIEW !== "1" ||
      env.EXPO_PUBLIC_CREW_PERKS_DEMO !== "0" ||
      env.EXPO_PUBLIC_CREW_PERKS_FEEDBACK !== "0") return;
  env.EXPO_PUBLIC_AA_REVIEW_ORIGIN = "https://" + env.VERCEL_URL;
  env.EXPO_PUBLIC_BUILD_ID = env.VERCEL_GIT_COMMIT_SHA;
}

module.exports = { configureCrewPerks, configureReviewSession };
