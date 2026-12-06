/**
 * ============================================================================
 * RULE OF THREE (R3) EMBEDDED BUNDLER SCRIPT FOR BUYFACTS
 * ============================================================================
 *
 * PURPOSE:
 * Builds the Rule of Three (R3) Vite app with base /rule-of-three-app/ and syncs
 * its dist output into BuyFacts at `public/rule-of-three-app/`.
 *
 * SOURCE (first match wins):
 *   1. $R3_SOURCE_DIR
 *   2. ../Rule of Three (R3) concept/r3   (relative to the BuyFacts root)
 *   3. ../R3
 *
 * HOW TO RUN:
 *   npm run embed-r3
 *   R3_SOURCE_DIR="/path/to/r3" npm run embed-r3
 * ============================================================================
 */

import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const BASE = "/rule-of-three-app/";
// Files the bundle references that may not ship in dist; never deleted by the stale-file sweep.
const PRESERVED_ASSETS = new Set(["Arrow Up.svg"]);

const buyfactsDir = path.resolve(import.meta.dirname, "..");
const candidates = [
  process.env.R3_SOURCE_DIR,
  path.resolve(buyfactsDir, "..", "Rule of Three (R3) concept", "r3"),
  path.resolve(buyfactsDir, "..", "R3"),
].filter(Boolean);
const r3Dir = candidates.find((dir) => fs.existsSync(path.join(dir, "package.json")));
const targetAppDir = path.join(buyfactsDir, "public", "rule-of-three-app");

if (!r3Dir) {
  console.error(`ERROR: R3 repository not found. Looked in:\n  ${candidates.join("\n  ")}`);
  process.exit(1);
}

console.log("--------------------------------------------------");
console.log("Starting Rule of Three (R3) Embedded App Bundler...");
console.log(`R3 Source:     ${r3Dir}`);
console.log(`Target Output: ${targetAppDir}`);
console.log("--------------------------------------------------");

try {
  console.log(`\n[1/4] Building Rule of Three production bundle (base ${BASE})...`);
  execSync(`npx vite build --base=${BASE}`, { cwd: r3Dir, stdio: "inherit" });

  const distDir = path.join(r3Dir, "dist");
  const distIndex = path.join(distDir, "index.html");
  if (!fs.existsSync(distIndex)) {
    throw new Error(`Build output not found at ${distIndex}`);
  }
  if (!fs.readFileSync(distIndex, "utf-8").includes(`${BASE}assets/`)) {
    throw new Error(`dist/index.html does not reference ${BASE}assets/; check the Vite base setting`);
  }

  console.log("\n[2/4] Removing stale files from public/rule-of-three-app/assets/...");
  const targetAssets = path.join(targetAppDir, "assets");
  const distAssets = new Set(fs.readdirSync(path.join(distDir, "assets")));
  if (fs.existsSync(targetAssets)) {
    for (const name of fs.readdirSync(targetAssets)) {
      if (!distAssets.has(name) && !PRESERVED_ASSETS.has(name)) {
        fs.rmSync(path.join(targetAssets, name), { recursive: true });
        console.log(`  removed ${name}`);
      }
    }
  }

  console.log("\n[3/4] Syncing dist output to public/rule-of-three-app/...");
  fs.cpSync(distDir, targetAppDir, { recursive: true });

  console.log("\n[4/4] Verifying embedded deployment...");
  for (const name of PRESERVED_ASSETS) {
    if (!fs.existsSync(path.join(targetAssets, name))) {
      throw new Error(`Preserved asset missing: assets/${name}`);
    }
  }

  console.log("--------------------------------------------------");
  console.log("Rule of Three embedded bundle synced to public/rule-of-three-app/");
  console.log("Run: npx tsx --test tests/rule-of-three-embed-integration.test.ts");
  console.log("--------------------------------------------------");
} catch (error) {
  console.error("FATAL: Rule of Three bundler encountered an error:", error.message);
  process.exit(1);
}
