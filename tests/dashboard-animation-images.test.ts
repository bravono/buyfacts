import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const BUYFACTS_ROOT = path.resolve(__dirname, "..");
const component = fs.readFileSync(
  path.join(BUYFACTS_ROOT, "components", "DashboardAnimation", "DashboardAnimation.tsx"),
  "utf-8",
);

test("Dashboard animation images on All Products and Research Imperatives", async (t) => {
  for (const name of ["image2.webp", "image3.webp"]) {
    await t.test(`${name} is used, exists and is under 1 MB`, () => {
      assert.ok(component.includes(`"/dashboard-animation/${name}"`), `component must load ${name}`);
      const file = path.join(BUYFACTS_ROOT, "public", "dashboard-animation", name);
      assert.ok(fs.existsSync(file), `${name} must exist in public/dashboard-animation`);
      assert.ok(fs.statSync(file).size < 1024 * 1024, `${name} must be under 1 MB`);
    });
  }

  await t.test("no PNG is loaded for the animation", () => {
    assert.ok(!/dashboard-animation\/[^"]+\.png/.test(component), "component must not load PNG files");
  });
});
