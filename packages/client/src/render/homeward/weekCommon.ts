import type { CharacterId } from '@lodgy/shared';
import type { HumanLook } from '../humanRig';
import { gesture, turn, WINDOWS, type Fig, type Gesture, type Stage } from './weekKit';

export interface WeekSet {
  // m of the picture's height where the friends stand (a window is as wide), and the height the camera looks at.
  h: number;
  cy: number;
  lift?: number;
  build(stage: Stage, friends: readonly CharacterId[]): void;
}

// Standing friends: seen from the knees up, a little air over the head.
export const UPRIGHT = { h: 1.3, cy: 0.95, lift: 0.25 };

const POSES: readonly Gesture[] = ['wave', 'idle', 'hips', 'cheer', 'idle', 'wave'];

export const plain = (top: string, trousers: string, skin = '#a56b43', face = 1): HumanLook => ({ skin, top, trousers, shoes: '#2b2624', hair: { style: 'short', colour: '#1e1712' }, facial: 'moustache', outfit: 'sweatshirt', glasses: 'none', hat: 'none', face });

// The windows the friends take, in the order they are named.
export const windowsFor = (friends: readonly CharacterId[]) => WINDOWS[Math.min(6, friends.length)]!;

// Friends standing side by side, one to a window, each in a different pose.
export function standing(stage: Stage, friends: readonly CharacterId[], z = 0, poses: readonly Gesture[] = POSES, y = 0): Fig[] {
  const windows = windowsFor(friends);
  return friends.map((id, i) => {
    const deep = z + (i % 2) * 0.18;
    const x = stage.at(windows[i]!, deep);
    const figure = stage.friend(id, { x, y, z: deep, ry: stage.facing(x, deep), phase: (i * 0.17) % 1 });
    // The idle clip hunches: stood up straight first.
    turn(figure, 'spine', 'x', -0.1);
    turn(figure, 'head', 'x', -0.1);
    gesture(figure, poses[i % poses.length]!);
    turn(figure, 'head', 'z', (i % 2 ? -1 : 1) * 0.08);
    stage.shadow(x, deep, 0.85, 0.6, 0.5, y + 0.012);
    return figure;
  });
}
