// The flight's fixed views. A friend is [state, x, y over the basket floor (or null: on the floor), z, yaw, extra].
import { BASKET_SPOTS, FLIGHT_STOPS, levelY } from '../../packages/shared/src/courses/balloonLayout.ts';
import { parachuteAt } from '../../packages/shared/src/courses/balloonMotion.ts';

const IDS = ['sounile', 'rafael', 'nandan', 'alexander', 'luiz', 'huu'];
// Yaw that faces from (x, z) towards (tx, tz).
const facing = (x, z, tx, tz) => Math.atan2(x - tx, z - tz);

const stand = (x, y, z, tx, tz, extra = {}) => ({ x, y, z, yaw: facing(x, z, tx, tz), state: 'up', clip: 'idle', ...extra });
// In the basket, on the six places, looking at a point.
const aboard = (y, tx, tz) => IDS.map((_, i) => stand(BASKET_SPOTS[i].x, y, BASKET_SPOTS[i].z, tx, tz));
// Three on each side of the basket floor, clear of the middle.
const rows = (y, at, tx, tz) => at.map(([x, z]) => stand(x, y, z, tx, tz));

const thing = (stop, id, garment, place) => ({ id: `${id}-${garment}`, owner: id, garment, place, level: FLIGHT_STOPS[stop - 1].places.find((p) => p.id === place).level });
const things = (stop, list) => list.map(([id, garment, place]) => thing(stop, id, garment, place));

const chuteAt = (t, basketY) => parachuteAt(t, basketY, BASKET_SPOTS[2], false);

const STOP1 = things(1, [['huu', 'scarf', 'b'], ['nandan', 'jacket', 'b'], ['alexander', 'top', 'd'], ['luiz', 'leftShoe', 'd']]);
const STOP2 = things(2, [['huu', 'scarf', 'b'], ['alexander', 'top', 'b'], ['nandan', 'trousers', 'b'], ['rafael', 'glove', 'b'], ['luiz', 'jacket', 'k'], ['sounile', 'sock', 'd']]);
const STOP3 = things(3, [['huu', 'top', 'b'], ['luiz', 'scarf', 'm'], ['sounile', 'jacket', 'f'], ['rafael', 'trousers', 'd'], ['nandan', 'glove', 'f']]);
const STOP4 = things(4, [['huu', 'jacket', 'b'], ['luiz', 'top', 'i'], ['rafael', 'scarf', 'f'], ['alexander', 'sock', 'd']]);

const Y2 = levelY(1);
const Y3 = levelY(2);

export const VIEWS = [
  { name: '01-takeoff', part: 'takeoff', t: 4, seconds: 4.2, from: [9.5, 2.2, 12.5], to: [0, 5.2, 0], friends: aboard(0, 9, 12) },
  { name: '02-takeoff-basket', part: 'takeoff', t: 9, seconds: 9.1, from: [-0.15, 2.05, 1.85], to: [0, 1.05, -1.2], friends: rows(0, [[-0.95, -1.35], [0, -1.5], [0.95, -1.35], [-0.8, -0.35], [0.75, -0.45], [-0.9, 0.55]], 0, 2.5) },
  {
    name: '03-stop1-basket', part: 'stop1', t: 14, seconds: 30, basketY: 0, things: STOP1, gas: [], from: [-0.7, 1.75, 0.75], to: [10, 0.9, -0.9],
    friends: [stand(0.95, 0, -0.55, 6, 0), stand(0.5, 0, -1.5, 8, -2), stand(1.0, 0, 0.55, 12, 1), stand(-0.8, 0, -1.3, 6, -4), stand(-1.0, 0, -0.4, -12, 0), stand(-0.2, 0, 1.5, 12, 3)],
  },
  {
    name: '04-stop2-deck', part: 'stop2', t: 18, seconds: 30.4, basketY: Y2, things: STOP2, gas: [], from: [9.9, 4.35, 1.15], to: [13.4, 3.35, -0.1],
    friends: [stand(12.45, Y2, 0.85, 13.35, 0), ...rows(Y2, [[-0.8, -1.3], [0, -1.3], [0.8, -1.3], [-0.8, 0.4], [-0.8, 1.3]], 13, 0)],
  },
  {
    name: '05-stop3-wide', part: 'stop3', t: 30, seconds: 33, basketY: Y2, things: STOP3, gas: [{ place: 'g', level: 0 }], from: [9, 17, 50], to: [5, 3.5, 0], burn: { way: 1, by: 'huu', warn: false },
    friends: [stand(14.75, Y3, 0.8, 0, 0), ...rows(Y2, [[-0.8, -1.3], [0, -1.3], [0.8, -1.3], [-0.8, 0.4], [-0.8, 1.3]], 14, 0)],
  },
  {
    name: '06-stop4-sun', part: 'stop4', t: 40, seconds: 76, basketY: levelY(1), things: STOP4, gas: [{ place: 'g', level: 1 }], from: [-30, 5, 40], to: [3, 6.5, -2],
    friends: aboard(levelY(1), 10, -10),
  },
  {
    name: '07-jump-first-person', part: 'stop1', t: 20, seconds: 30, basketY: 0, things: STOP1, gas: [], self: 'sounile', from: [3.0, 2.35, 0.1], to: [7.6, 0.1, 0],
    friends: [{ x: 3.0, y: 1.0, z: 0.1, yaw: -Math.PI / 2, state: 'up', clip: 'jumpLoop', velocity: [5.2, 0.2, 0], grounded: false }, ...rows(0, [[-0.8, -1.3], [0, -1.3], [0.8, -1.3], [-0.8, 0.4], [-0.8, 1.3]], 6, 0)],
  },
  {
    name: '08-jump-ring', part: 'stop1', t: 22, seconds: 30, basketY: 0, things: STOP1, gas: [], from: [1.6, 3.4, 6.2], to: [5.2, 0.4, 0],
    friends: [{ x: 3.1, y: 0.95, z: 0.2, yaw: -Math.PI / 2, state: 'up', clip: 'jumpLoop', velocity: [5.0, 0.4, 0], grounded: false }, ...rows(0, [[-0.8, -1.3], [0, -1.3], [0.8, -1.3], [-0.8, 0.4], [-0.8, 1.3]], 6, 0)],
  },
  {
    name: '09-parachute', part: 'stop2', t: 26, seconds: 30, basketY: Y2, things: [], gas: [], from: [-6.5, Y2 + 6.5, 9], to: [-6.2, Y2 + 8, -6],
    friends: [{ ...chuteAt(4.3, Y2), absolute: true, yaw: facing(-6, -6, 0, 0), state: 'chute', clip: 'jumpLoop', left: 3.7 }, ...rows(Y2, [[-0.8, -1.3], [0, -1.3], [0.8, -1.3], [-0.8, 0.4], [-0.8, 1.3]], -6, -6)],
  },
  {
    name: '10-down-helped', part: 'stop1', t: 26, seconds: 30, basketY: 0, things: [], gas: [], from: [0.85, 1.35, -1.7], to: [-0.7, 0.8, -0.2],
    friends: [
      { x: -0.85, y: 0, z: -0.3, yaw: facing(-0.85, -0.3, 1, -1.4), state: 'down', clip: 'sit', help: 0.6 },
      stand(-0.1, 0, 0.05, -0.85, -0.3, { clip: 'crouchIdle' }),
      stand(0.8, 0, -0.25, -0.85, -0.3), stand(-0.6, 0, 1.0, -0.85, -0.3), stand(0.45, 0, 0.85, -0.85, -0.3), stand(-1.0, 0, -1.5, -0.85, -0.3),
    ],
  },
  {
    name: '11-rucksack', part: 'stop1', t: 30, seconds: 30, basketY: 0, things: STOP1, gas: [{ place: 'g', level: 0 }], from: [15.9, 2.3, 2.5], to: [19.1, 0.6, -0.1],
    friends: [stand(17.9, 0, 0.7, 19, 0, { bag: ['gas', { id: 'x', owner: 'huu', garment: 'scarf' }] }), ...rows(0, [[-0.8, -1.3], [0, -1.3], [0.8, -1.3], [-0.8, 0.4], [-0.8, 1.3]], 6, 0)],
  },
  { name: '12-sunrise', part: 'sunrise', t: 17, seconds: 30, basketY: 0, from: [-0.45, 2.0, 1.55], to: [3.2, 1.05, -3], friends: rows(0, [[1.05, -0.85], [1.1, 0.05], [0.25, -1.45], [-0.55, -1.5], [0.45, -0.45], [-0.9, -0.55]], 8, -11) },
  {
    name: '13-group-photo', part: 'sunrise', t: 22, seconds: 33, basketY: 0, from: [4.6, 2.35, -1.9], to: [0, 0.95, 0.05],
    friends: rows(0, [[1.05, -1.25], [1.05, -0.4], [1.05, 0.45], [0.2, -0.85], [0.2, 0.05], [0.25, 0.95]], 6, -2.2).map((f, i) => ({ ...f, emote: i % 2 === 0 ? 'wave' : null })),
  },
    {
    name: '14-landing', part: 'sunrise', t: 45, seconds: 30, basketY: 0, from: [9, 4.2, 12.5], to: [-5.5, 0.4, -0.5],
    // Where the rules set them, as they were rolled out.
    friends: IDS.map((_, i) => stand(3, -0.2, (i - 2.5) * 0.9, [9, 1, 6, -2, 8, 3][i], [12, 8, -3, 5, 6, 10][i], { clip: i % 3 === 1 ? 'crouchIdle' : 'idle', emote: i === 2 || i === 5 ? 'wave' : null })),
  },

  {
    name: '15-tourist-close', part: 'stop2', t: 21, seconds: 31.6, basketY: Y2, gas: [], from: [11.55, 3.75, 0.25], to: [13.4, 3.25, 0],
    things: things(2, [['huu', 'scarf', 'b'], ['huu', 'scarf', 'b'], ['rafael', 'glove', 'b'], ['nandan', 'sock', 'b'], ['nandan', 'secondSock', 'b'], ['luiz', 'leftShoe', 'b'], ['luiz', 'rightShoe', 'b'], ['alexander', 'jacket', 'b']]).map((t, i) => (i === 1 ? { ...t, id: 'sounile-scarf', owner: 'sounile' } : t)),
    friends: rows(Y2, [[-0.8, -1.3], [0, -1.3], [0.8, -1.3], [-0.8, 0.4], [-0.8, 1.3], [0, 1.3]], 13, 0),
  },
  { name: '16-ride', part: 'ride2', t: 6.5, seconds: 45, basketY: Y2 + 1.2, from: [38, 14, 34], to: [0, 4, -12], burn: null, friends: aboard(Y2 + 1.2, 6, -8) },
];
