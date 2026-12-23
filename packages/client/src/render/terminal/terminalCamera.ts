import { IDENTITY, TERMINAL, type Box } from '@lodgy/shared';

// A box over the terminal for the third-person camera to stop at.
export const ARRIVAL_CAMERA_CEILING: Box = {
  center: { x: (TERMINAL.x0 + TERMINAL.x1) / 2, y: TERMINAL.height + 0.1, z: (TERMINAL.z0 + TERMINAL.z1) / 2 },
  halfExtents: { x: (TERMINAL.x1 - TERMINAL.x0) / 2, y: 0.2, z: (TERMINAL.z0 - TERMINAL.z1) / 2 },
  rot: IDENTITY,
};
