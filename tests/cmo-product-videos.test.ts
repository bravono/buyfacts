import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const BUYFACTS_ROOT = path.resolve(__dirname, "..");
const home = fs.readFileSync(path.join(BUYFACTS_ROOT, "app", "page.tsx"), "utf-8");

test("CMO product videos in the player below The Great Eight", async (t) => {
  await t.test("lists the Cubicon coffee video and the four CMO titles in order", () => {
    const titles = [
      "Cubicon over Coffee",
      "Cubicon for the CMO",
      "Rule of Three for the CMO",
      "TRIAD for the CMO",
      "Research Libs for the CMO",
    ];
    const positions = titles.map((title) => home.indexOf(`title: "${title}"`));
    positions.forEach((pos, i) => assert.ok(pos > -1, `missing "${titles[i]}"`));
    assert.deepEqual([...positions].sort((a, b) => a - b), positions, "titles must stay in order");
  });

  await t.test("CMO videos lead the player list and empty entries are hidden", () => {
    assert.ok(home.includes("...CMO_VIDEOS,"), "CMO videos must be spread into GREAT_EIGHT_VIDEOS");
    assert.ok(
      home.includes('.filter((video) => video.src.trim() !== "")'),
      "entries without a video URL must not show",
    );
  });
});
