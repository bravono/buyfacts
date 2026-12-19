import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const footer = fs.readFileSync(path.join(path.resolve(__dirname, ".."), "components", "Footer.tsx"), "utf-8");

test("Footer shows Robert's copyright notice", () => {
  assert.ok(footer.includes("Copyright 2027, BuyFacts, Inc. All Rights Reserved."), "footer must carry the 2027 notice");
  assert.ok(!footer.includes("new Date().getFullYear()"), "the year must not change with the visitor's clock");
});
