import { VILLA_FLOOR, vec3, type Vec3 } from '@lodgy/shared';
import { SCREEN_AT } from './demoScreen';
import { aimDirection } from './firstPersonCamera';

export const DEMO_FOV = 40;
// Just over the middle of the screen rolled down, so that the show's title card does not lie on it; and a sitter's eyes, above the floor.
const SCREEN_Y = 2.03;
const EYE_Y = 1.18;
// Where the camera stands from the eyes in third person: behind, beside the head and a little above it.
const BACK = 0.6;
const SIDE = 0.35;
const RISE = 0.2;

export interface DemoView {
  // `seat` is the sofa seat one watches from, or null when one does not; the screen is looked at on sitting down, and `aim` turns from there.
  update(seat: { x: number; z: number } | null, aim: { yaw: number; pitch: number }, firstPerson: boolean): { position: Vec3; target: Vec3 } | null;
}

export function createDemoView(): DemoView {
  let sat: { yaw: number; pitch: number } | null = null;
  return {
    update(seat, aim, firstPerson) {
      if (!seat) {
        sat = null;
        return null;
      }
      sat ??= { ...aim };
      const floor = VILLA_FLOOR.house;
      const far = Math.hypot(SCREEN_AT.x - seat.x, SCREEN_AT.z - seat.z);
      const [fx, fz] = [(SCREEN_AT.x - seat.x) / far, (SCREEN_AT.z - seat.z) / far];
      // The shoulder on the side of the table, away from the sofa's arms.
      const side = firstPerson ? 0 : Math.sign((SCREEN_AT.x - seat.x) * -fz) || 1;
      const back = firstPerson ? 0 : BACK;
      const position = vec3(seat.x - fx * back - fz * side * SIDE, floor + EYE_Y + (firstPerson ? 0 : RISE), seat.z - fz * back + fx * side * SIDE);
      const [dx, dy, dz] = [SCREEN_AT.x - position.x, floor + SCREEN_Y - position.y, SCREEN_AT.z - position.z];
      const turn = Math.atan2(Math.sin(aim.yaw - sat.yaw), Math.cos(aim.yaw - sat.yaw));
      const look = aimDirection(Math.atan2(-dx, -dz) + turn, Math.max(-1.2, Math.min(1.2, Math.atan2(dy, Math.hypot(dx, dz)) + aim.pitch - sat.pitch)));
      return { position, target: vec3(position.x + look.x * 10, position.y + look.y * 10, position.z + look.z * 10) };
    },
  };
}
