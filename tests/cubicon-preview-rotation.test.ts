import test from "node:test";
import assert from "node:assert/strict";
import { FACE_YAW, nextYaw } from "../app/cubicon-preview/rotation";

const TAU = Math.PI * 2;
const sameFace = (yaw: number, screen: string) =>
  Math.abs((((yaw - FACE_YAW[screen]) % TAU) + TAU) % TAU) < 1e-9;

test("nextYaw lands on the requested face, turning the requested way", () => {
  for (const screen of Object.keys(FACE_YAW)) {
    for (const current of [-7, -1, 0, 0.5, 3, 10]) {
      const right = nextYaw(current, screen, "right");
      assert.ok(sameFace(right, screen) && right > current && right - current <= TAU + 0.2);
      const left = nextYaw(current, screen, "left");
      assert.ok(sameFace(left, screen) && left < current && current - left <= TAU + 0.2);
    }
  }
});

test("nextYaw always spins visibly, even onto the face already showing", () => {
  assert.equal(nextYaw(0, "Active_front", "right"), TAU);
  assert.equal(nextYaw(0, "Active_front", "left"), -TAU);
});
