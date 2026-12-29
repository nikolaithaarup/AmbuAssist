import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync, cpSync } from "node:fs";
import { resolve } from "node:path";

function resolveBuildId() {
  const environmentBuildId =
    process.env.EXPO_PUBLIC_BUILD_ID?.trim() ||
    process.env.VERCEL_GIT_COMMIT_SHA?.trim() ||
    process.env.VERCEL_URL?.trim() ||
    process.env.GITHUB_SHA?.trim();
  if (environmentBuildId) return environmentBuildId;

  const gitResult = spawnSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
    windowsHide: true,
  });
  return gitResult.status === 0 && gitResult.stdout.trim()
    ? gitResult.stdout.trim()
    : "development";
}

const assets = spawnSync(process.execPath, [resolve("scripts", "buildBrandIcons.mjs")], { stdio: "inherit" });
if (assets.error) throw assets.error;
if (assets.status !== 0) process.exit(assets.status ?? 1);

const audioAssets = spawnSync(process.execPath, [resolve("scripts", "buildWatchAudio.mjs")], { stdio: "inherit" });
if (audioAssets.error) throw audioAssets.error;
if (audioAssets.status !== 0) process.exit(audioAssets.status ?? 1);

// Production exposes the de-identified scanner test workflow only; scanned data cannot trigger clinical assessment.
if (process.env.VERCEL_ENV === "production") {
  process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW = "1";
} else if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF === "feat/vgas-camera-review") {
  process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW = "1";
}
if (process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW === "1") {
  const ocr = spawnSync(process.execPath, [resolve("scripts", "prepareVgasOcr.mjs")], { stdio: "inherit" });
  if (ocr.error) throw ocr.error;
  if (ocr.status !== 0) process.exit(ocr.status ?? 1);
}

// Never expose a signed-out presenter on production or unrelated Vercel branches.
if (process.env.VERCEL_ENV) {
  process.env.EXPO_PUBLIC_CREW_PERKS_DEMO =
    process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF === "preview/crew-perks" ? "1" : "0";
} else if (process.env.GITHUB_ACTIONS === "true" && process.env.GITHUB_REF_NAME === "preview/crew-perks") {
  process.env.EXPO_PUBLIC_CREW_PERKS_DEMO = "1";
}

if (process.env.EXPO_PUBLIC_CREW_PERKS_DEMO === "1") {
  const catalogue = JSON.parse(readFileSync(resolve("src/features/perks/published.json"), "utf8"));
  if (!Array.isArray(catalogue) || catalogue.length) {
    throw new Error("Keep published.json empty in a fictional crew perks preview.");
  }
}

if (process.env.EXPO_PUBLIC_CREW_PERKS_FEEDBACK === "1" && process.env.EXPO_PUBLIC_CREW_PERKS_DEMO !== "1") {
  const checked = spawnSync(process.execPath, ["--import", "tsx", resolve("scripts", "crewPerksFeedbackManifest.ts"), "--validate"], { stdio: "inherit" });
  if (checked.error) throw checked.error;
  if (checked.status !== 0) process.exit(checked.status ?? 1);
}

const buildId = resolveBuildId();
const versionPath = resolve("public", "version.json");
const expoCliPath = resolve("node_modules", "expo", "bin", "cli");
let exitCode = 1;

mkdirSync(resolve("public"), { recursive: true });
writeFileSync(versionPath, `${JSON.stringify({ buildId })}\n`, "utf8");

try {
  const result = spawnSync(
    process.execPath,
    [expoCliPath, "export", "--platform", "web", "--clear"],
    {
      stdio: "inherit",
      env: { ...process.env, EXPO_PUBLIC_BUILD_ID: buildId },
    },
  );
  if (result.error) throw result.error;
  exitCode = result.status ?? 1;
} finally {
  rmSync(versionPath, { force: true });
}

if (exitCode !== 0) process.exit(exitCode);
// Explicitly include standalone watch assets in static production output.
for (const name of ["watch.html", "watch.css", "watch.js", "watch-alerts.js", "watch-audio.js", "watch-tone-precharge.wav", "watch-tone-cycle.wav", "watch-tone-adrenaline.wav", "watch-tone-adrenaline-warning.wav", "watch-qrcode.js", "watch-qrcode.LICENSE.txt"]) {
  copyFileSync(resolve("public", name), resolve("dist", name));
}


if (process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW === "1") {
  cpSync(resolve("public", "vgas-ocr"), resolve("dist", "vgas-ocr"), { recursive: true });
}
