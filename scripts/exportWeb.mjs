import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, copyFileSync, cpSync } from "node:fs";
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

// Production and general review deployments must not expose patient-image or PPJ test flows.
// Opt-in only on the dedicated scanner review branch or a local synthetic test build.
if (process.env.VERCEL_ENV === "production" ||
    (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF !== "feat/vgas-camera-review")) {
  process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW = "0";
}
if (process.env.EXPO_PUBLIC_VGAS_SCAN_PREVIEW === "1") {
  const ocr = spawnSync(process.execPath, [resolve("scripts", "prepareVgasOcr.mjs")], { stdio: "inherit" });
  if (ocr.error) throw ocr.error;
  if (ocr.status !== 0) process.exit(ocr.status ?? 1);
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
