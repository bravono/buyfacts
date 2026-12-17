import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { resolveShareUrl } from "../lib/share";

const BUYFACTS_ROOT = path.resolve(__dirname, "..");
const read = (...parts: string[]) => fs.readFileSync(path.join(BUYFACTS_ROOT, ...parts), "utf-8");

test("Share button and Rule of Three actions", async (t) => {
  await t.test("resolveShareUrl turns a site path into a full link and keeps full links", () => {
    assert.equal(resolveShareUrl("/rule-of-three", "https://buyfacts.com"), "https://buyfacts.com/rule-of-three");
    assert.equal(resolveShareUrl("https://example.org/x", "https://buyfacts.com"), "https://example.org/x");
  });

  await t.test("ShareButton uses the share sheet, then the clipboard, then shows the link", () => {
    const src = read("components", "common", "ShareButton.tsx");
    assert.ok(src.includes("navigator.share"), "must try the device share sheet");
    assert.ok(src.includes("navigator.clipboard.writeText"), "must fall back to copying the link");
    assert.ok(src.includes('state === "manual"'), "must show the link when copying is not allowed");
    assert.ok(!src.includes("window.alert") && !src.includes("window.prompt"), "must not open browser dialogs");
  });

  await t.test("Rule of Three viewer has Rule List, Share to the start page, and Print / Save PDF", () => {
    const src = read("components", "r3", "RuleOfThreeViewer.tsx");
    assert.ok(src.includes('subPath: "RuleList"'), "must offer a Rule List tab");
    assert.ok(src.includes('RULE_OF_THREE_SHARE_PATH = "/rule-of-three"'), "Share must point to the start page");
    assert.ok(src.includes("<ShareButton"), "must render the shared ShareButton");
    assert.ok(src.includes("win.print()"), "Print must print the app's current screen");
  });

  await t.test("Rule of Three page has a slot for the intro video", () => {
    const src = read("app", "rule-of-three", "page.tsx");
    assert.ok(src.includes("R3_INTRO_VIDEO_URL"), "must keep a single place for the intro video link");
  });
});
