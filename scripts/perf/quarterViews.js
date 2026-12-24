// The quarter's grade, as quarterHeight has it.
const GRADE = [[-310, 5.6], [-230, 5.6], [-140, 3.4], [-90, 3.4], [-50, 2.4], [100, 2.4], [200, 0], [340, 0]];
const h = (z) => {
  const i = GRADE.findIndex(([to]) => to >= z);
  const [z0, h0] = GRADE[Math.max(0, i - 1)];
  const [z1, h1] = GRADE[Math.max(0, i)];
  return z1 === z0 ? h1 : h0 + ((h1 - h0) * (z - z0)) / (z1 - z0);
};

// name, eye, look at, the car and the attendant.
const at = (x, up, z) => [x, h(z) + up, z];

export const VIEWS = [
  ['start', at(43, 3.6, 302), at(40, 2.4, 240), { car: [43, 290, 0] }],
  ['roundA', at(-231, 5, -119), at(-196, 1.5, -121), { car: [-220, -118, -1.57] }],
  ['roundB', at(-101, 5, -117.5), at(-134, 1, -121), { car: [-110, -117, 1.57] }],
  ['bigRound', at(-129, 7, -222), at(-130, 1, -258), { car: [-118, -241, 0.8] }],
  ['tower', at(150, 2.6, -178), at(275, 40, -215), { car: [162, -179, -1.57] }],
  ['casino', at(-196, 3.6, -62), at(-212, 5, -90), { car: [-190, -72, 1.57] }],
  ['restaurant', at(6, 3, -26.5), at(23, 3.4, -46), { car: [20, -35.7, 1.57], parked: true }],
  ['door', at(20, 1.9, -36), at(20, 2, -52), { car: [6, -27, 1.57] }],
  ['bay-above', at(20, 15, -26), at(21, 0, -37), { car: [23, -31, 1.3], signal: 'left' }],
  ['driver', at(31, 2.4, -32.6), at(18, 0.9, -37), { car: [27, -33, 1.3], signal: 'back' }],
  ['park', at(-58, 3.5, -133), at(-30, 0.5, -185), { car: [-57, -130, 0] }],
  ['roadworks', at(40, 4, 62), at(40, 1.5, 24), { car: [40, 54, 0] }],
  ['ramparts', at(-90, 3.2, 52), at(-30, 3, 37), { car: [-52, 50, -1.57] }],
  ['avenue', at(-61, 2.6, -112), at(-60, 2.6, -40), { car: [-57, -103, Math.PI] }],
];
