import { expect, test } from 'vitest';
import { wishDirection } from '../../walk';
import { FACE_LEFT, FACE_RIGHT, sideInput } from './sideWalk';

const still = { move: 0, jump: false, crouch: false, sprint: false, use: false };

test('right is toward the plane, left toward the lounge, and nothing leads toward the camera', () => {
  for (const [move, x] of [[1, 1], [-1, -1], [0.5, 0.5], [-3, -1]] as const) {
    const input = sideInput({ ...still, move }, still, FACE_RIGHT);
    const wish = wishDirection(input.yaw, input.moveX, input.moveY);
    expect(wish.x).toBeCloseTo(x);
    expect(wish.z).toBeCloseTo(0);
  }
});

test('he keeps facing the way he last went', () => {
  expect(sideInput(still, still, FACE_LEFT).yaw).toBe(FACE_LEFT);
  expect(sideInput({ ...still, move: 1 }, still, FACE_LEFT).yaw).toBe(FACE_RIGHT);
});

test('a jump and a crouch are pressed once while the key is held', () => {
  const down = { ...still, jump: true, crouch: true };
  expect(sideInput(down, still, FACE_RIGHT)).toMatchObject({ jumpPressed: true, crouchPressed: true, crouch: true });
  expect(sideInput(down, down, FACE_RIGHT)).toMatchObject({ jumpPressed: false, crouchPressed: false, crouch: true });
});

test('a move that is no number is standing still', () => {
  expect(sideInput({ ...still, move: Number.NaN }, still, FACE_RIGHT).moveY).toBe(0);
});
