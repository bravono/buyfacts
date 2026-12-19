// Yaw (radians, about Y) that turns each Cubicon9.glb screen material toward the camera (+Z).
export const FACE_YAW: Record<string, number> = {
  Active_front: 0,
  Active_side_l: Math.PI / 2,
  Active_back: Math.PI,
  Active_side_r: -Math.PI / 2,
};

const TAU = Math.PI * 2;
const MIN_TURN = 0.2; // a puzzle that reuses the current face still gets a full visible spin

/** Next absolute yaw that shows `screen`, turning in `direction` from `current`. */
export function nextYaw(current: number, screen: string, direction?: string): number {
  const base = FACE_YAW[screen] ?? 0;
  if (direction === "left") {
    const k = Math.floor((current - MIN_TURN - base) / TAU);
    return base + k * TAU;
  }
  const k = Math.ceil((current + MIN_TURN - base) / TAU);
  return base + k * TAU;
}
