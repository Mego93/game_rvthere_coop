import { deepFreeze } from '../math';
import { VILLA_FLOOR } from './villaSolids';

// A place where a piece of clothing lies at the villa on Friday morning; y is the surface it lies on.
export interface DressingPlace {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

const { house: H, terrace: T } = VILLA_FLOOR;
// Heights of the drawn surfaces above their floor.
const BED = 0.44;
const SOFA = 0.45;
const CHAIR = 0.5;
const POUF = 0.42;
const LOUNGER = 0.43;

const at = (x: number, z: number, y: number, yaw: number): DressingPlace => ({ x, y, z, yaw });
const floor = (x: number, z: number, yaw: number) => at(x, z, H, yaw);
const outside = (x: number, z: number, yaw: number) => at(x, z, T, yaw);

const bedrooms: DressingPlace[] = [
  // The foot of each of the six beds.
  ...[0.4, -0.9, 2.2, -2.6, 1.3, -0.3].map((yaw, i) => at(-2.5 + 1.8 * i, -12.95, H + BED, yaw)),
  floor(-1.6, -11.6, 1.1), floor(0.2, -11.1, -2), floor(2.0, -11.5, 0.3), floor(4.3, -11.2, 2.7), floor(5.7, -11.8, -1.2),
  floor(-3.0, -12.0, 0.9), floor(0.9, -16.5, -0.6), floor(4.4, -17.8, 1.9), floor(-1.8, -19.2, -2.8), floor(6.9, -19.6, 0.1), floor(1.5, -20.8, 2.4),
  floor(1.2, -4.2, -1.7), floor(3.9, -3.4, 0.7), floor(-2.6, -6.0, -0.2),
  at(2.2, -7.4, H + 0.766, 0.5), at(3.8, -7.2, H + 0.766, -1.4),
  at(6.3, -3.9, H + POUF, 1.6), at(8.6, -13.6, H + CHAIR, -1.57), at(8.9, -15, H + 0.5, 0.8),
];

const living: DressingPlace[] = [
  at(-10.5, -7.8, H + SOFA, 1.57), at(-6.5, -6.6, H + SOFA, -1.57), at(-7.5, -9.05, H + SOFA, 0.1),
  at(-8.5, -6.9, H + 0.42, 0.7), at(-12.55, -5.9, H + 0.8, 1.4),
  floor(-11.4, -3.2, -0.4), floor(-9.2, -4.0, 2.1), floor(-5.3, -6.4, -1.1), floor(-11.5, -9.9, 0.2), floor(-5.3, -8.8, -2.4), floor(-6.2, -3.2, 1.0),
];

const kitchen: DressingPlace[] = [
  at(-9.95, -11.4, H + 0.78, 0.2), at(-7.05, -11.4, H + 0.78, -0.6), at(-9.4, -14.4, H + 1.0, 1.2),
  floor(-10.8, -15.6, 0.5), floor(-7.0, -15.8, -1.9), floor(-5.8, -12.6, 2.9), floor(-11.6, -13.6, -0.8),
  at(-9.7, -10.52, H + CHAIR, 3.14),
];

const terrace: DressingPlace[] = [
  at(2.2, 5, T + LOUNGER, 1.57), at(4.7, 5, T + LOUNGER, 1.4),
  outside(-7.5, 0.5, 0.3), outside(-5.5, 2.2, -2.2), outside(-1.5, 1.5, 1.8), outside(1.0, 0.2, -0.7), outside(-10, 1.0, 2.5), outside(5.5, 1.5, -1.3),
  outside(-3, 4.5, 0.6), outside(7.5, 3.6, -2.7),
];

export const DRESSING_PLACES: readonly DressingPlace[] = deepFreeze([...bedrooms, ...living, ...kitchen, ...terrace]);
