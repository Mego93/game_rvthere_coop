import { VILLA_FLOOR, VILLA_SOLIDS, VILLA_WALLS, getCourse, vec3 } from '@lodgy/shared';
import { expect, test } from 'vitest';
import { cameraPlacement } from './shoulderCamera';
import { VILLA_CAMERA_BOXES } from './villaLayout';

test('the camera behind who stands at the goals board does not go into it', () => {
  const course = getCourse('villa');
  const boxes = [...course.ground, ...VILLA_WALLS, ...VILLA_CAMERA_BOXES];
  const board = VILLA_SOLIDS.find((solid) => solid.key === 'proc.board')!;
  const spot = course.spots!.find((entry) => entry.kind === 'board')!;
  for (const pitch of [0, -0.3]) {
    const { position } = cameraPlacement(vec3(spot.pos.x, VILLA_FLOOR.house + 1.6, spot.pos.z), 0, pitch, boxes);
    // In front of it, or looking over its top.
    expect(position.z < board.z - board.d / 2 || position.y > board.floor + board.h + 0.1).toBe(true);
  }
});
