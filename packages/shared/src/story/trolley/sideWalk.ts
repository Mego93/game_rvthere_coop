import { clamp } from '../../math';
import type { WalkInput } from '../../walk';

// Today's walking held to one lane: the yaw faces along it, so forward is left or right.

export interface LaneInput {
  // -1 to 1, toward the plane when positive. For Luiz on the trolley it is his lean.
  move: number;
  jump: boolean;
  crouch: boolean;
  sprint: boolean;
  use: boolean;
}

export const FACE_RIGHT = -Math.PI / 2;
export const FACE_LEFT = Math.PI / 2;
export const LANE_NEUTRAL: LaneInput = Object.freeze({ move: 0, jump: false, crouch: false, sprint: false, use: false });

export function sideInput(now: LaneInput, before: Pick<LaneInput, 'jump' | 'crouch'>, facing: number): WalkInput {
  const move = Number.isFinite(now.move) ? clamp(now.move, -1, 1) : 0;
  return {
    jumpPressed: now.jump && !before.jump,
    crouchPressed: now.crouch && !before.crouch,
    crouch: now.crouch,
    sprint: now.sprint,
    carrying: false,
    holdsProp: false,
    moveX: 0,
    moveY: Math.abs(move),
    yaw: move > 0 ? FACE_RIGHT : move < 0 ? FACE_LEFT : facing,
    speedScale: 1,
  };
}
