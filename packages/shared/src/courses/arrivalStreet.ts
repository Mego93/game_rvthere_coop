// The street outside the terminal: everything solid that stands there, as plain data. The course makes a wall box of each and the client draws from the same list.
export type StreetKind =
  | 'canopy-post' | 'bollard' | 'palm' | 'hedge' | 'zellige-wall' | 'fountain' | 'flag' | 'lamp' | 'bench' | 'cafe' | 'bin'
  | 'bus-shelter' | 'taxi-shelter' | 'sign-post' | 'flag-base' | 'totem' | 'trolley-shelter' | 'booth' | 'ticket-post'
  | 'taxi' | 'taxi-door' | 'sedan' | 'hatch'
  | 'fence' | 'pallets' | 'container' | 'tractor' | 'cart';

export interface StreetItem {
  kind: StreetKind;
  x: number;
  z: number;
  // Turn about +y, three's way; the front of a thing is local -z and its width local x.
  yaw: number;
  // Width, height and depth of the solid box, in the item's own axes.
  w: number;
  h: number;
  d: number;
  // The floor it stands on where that is not the top of the ground: the terrace and the deck name theirs.
  y?: number;
}

const SIZES: Record<StreetKind, readonly [number, number, number]> = {
  'canopy-post': [0.3, 4, 0.3],
  bollard: [0.24, 0.9, 0.24],
  palm: [0.35, 3, 0.35],
  hedge: [4, 1, 0.6],
  'zellige-wall': [3, 1, 0.5],
  fountain: [3.6, 1.2, 3.6],
  flag: [0.2, 4, 0.2],
  // The flag's stepped foot, drawn by the flag's model: low enough to step onto.
  'flag-base': [1.32, 0.3, 1.32],
  lamp: [0.3, 4, 0.3],
  bench: [1.8, 0.65, 0.8],
  cafe: [0.95, 1, 1.65],
  bin: [0.6, 1, 0.6],
  'bus-shelter': [3.5, 2.6, 1.7],
  'taxi-shelter': [3.5, 2.6, 1.7],
  'sign-post': [0.14, 3.6, 0.14],
  totem: [1.9, 3.4, 0.45],
  'trolley-shelter': [3.6, 2.3, 1.4],
  booth: [2.6, 2.6, 2.6],
  'ticket-post': [0.4, 1.2, 0.4],
  taxi: [4.4, 1.45, 1.9],
  'taxi-door': [1.1, 1.35, 0.12],
  sedan: [3.4, 1.5, 1.6],
  hatch: [2.75, 1.5, 1.5],
  fence: [8, 1.2, 0.2],
  pallets: [1.4, 1.2, 1.2],
  container: [6, 2.5, 2.4],
  tractor: [2.6, 1.6, 1.5],
  cart: [2.6, 1.75, 1.3],
};

const QUARTER = Math.PI / 2;
const EAST = -QUARTER;
// Along z instead of x.
const TURNED = QUARTER;

const item = (kind: StreetKind, x: number, z: number, yaw = 0, y?: number): StreetItem => {
  const [w, h, d] = SIZES[kind];
  return { kind, x, z, yaw, w, h, d, ...(y === undefined ? {} : { y }) };
};
const many = (kind: StreetKind, at: readonly (readonly [number, number])[], yaw = 0, y?: number): StreetItem[] => at.map(([x, z]) => item(kind, x, z, yaw, y));

const DECK = 3.5;
const TERRACE = 1;

// The sidewalk under the glass canopy along the front, with its bollards between the crossings.
const CROSSINGS: readonly (readonly [number, number])[] = [[-35, -25], [-5, 5], [25, 35]];
const BOLLARDS: [number, number][] = [];
for (let x = -38.75; x <= 39; x += 2.5) if (!CROSSINGS.some(([a, b]) => x > a && x < b)) BOLLARDS.push([x, -28.7]);

// The direction signs: a board over heads on two posts.
export const ROAD_SIGN_WIDTH = 2.6;
export const ROAD_SIGN_AT: readonly (readonly [number, number])[] = [[-30, -39], [7.5, -36.8], [37.5, -37]];
const signPosts: [number, number][] = ROAD_SIGN_AT.flatMap(([x, z]) => [-1, 1].map((side): [number, number] => [x + side * (ROAD_SIGN_WIDTH / 2 - 0.07), z]));
const flags = (at: readonly (readonly [number, number])[]): StreetItem[] => [...many('flag', at), ...many('flag-base', at)];

// The hire and staff cars in painted bays: the yard north of the deck and the long-stay park behind the taxi lane. A null leaves a bay empty.
export const PARKING: readonly { x: number; z: number; car: 'sedan' | 'hatch' | null }[] = [
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => ({ x: 62 + i * 2.75, z: -23, car: i % 4 === 2 ? null : i % 3 === 0 ? ('hatch' as const) : ('sedan' as const) })),
  ...[-97, -108].flatMap((z, row) => Array.from({ length: 24 }, (_, i) => ({ x: -40 + i * 2.75, z, car: (i * 7 + row * 3) % 5 < 2 ? null : (i + row) % 3 === 0 ? ('hatch' as const) : ('sedan' as const) }))),
];

export const ARRIVAL_STREET: readonly StreetItem[] = [
  ...PARKING.flatMap((bay) => (bay.car ? [item(bay.car, bay.x, bay.z, QUARTER)] : [])),
  ...many('lamp', [[-30, -102.5], [-8, -102.5], [14, -102.5]]),
  // The goods yard east of the terminal.
  item('container', 56, -5),
  item('container', 56, -12),
  item('container', 68, -14, TURNED),
  ...many('pallets', [[64, 2], [65.8, 2], [88, -6], [88, -8]]),
  item('tractor', 76, 4),
  item('cart', 79.2, 4),
  item('cart', 82.4, 4),
  // Palms in rows past the ends of the forecourt.
  ...[-100, -90, -80, -70].flatMap((x) => many('palm', [[x, -30], [x, -45], [x, -60]])),
  ...many('hedge', [[-85, -37.5], [-75, -52.5]]),
  // Under the canopy.
  ...many('canopy-post', [[-37, -28.2], [-23, -28.2], [-12, -28.2], [-6, -28.2], [6, -28.2], [12, -28.2], [23, -28.2], [37, -28.2]]),
  ...many('bollard', BOLLARDS),
  ...many('bin', [[-24.6, -24.9], [5.2, -24.9], [24.6, -24.9]]),
  ...many('bench', [[-20, -25.2], [-17, -25.2], [20.5, -25.2]]),
  item('trolley-shelter', 16, -25.4),
  item('cafe', -40.6, -27),
  // The drop-off lane: a taxi left across it, and lamps along its far kerb.
  item('taxi', -7, -32.6, 0.6),
  ...many('lamp', [[-48, -36.2], [-32, -36.2], [-17, -36.2], [17, -36.2], [46, -34]]),
  // The shelters' open sides face their lanes.
  item('bus-shelter', -23, -37.4, Math.PI),
  item('bus-shelter', 21, -37.4, Math.PI),
  ...many('sign-post', signPosts),
  // Planted medians either side of the terrace, palms in rows, and the gravel gardens beyond.
  ...many('palm', [[-14, -40], [-14, -46], [-14, -52], [13.5, -40], [13.5, -46], [13.5, -52]]),
  ...many('palm', [[-56, -44], [-48, -44], [-40, -44], [-32, -44], [-24, -44], [-56, -57], [-48, -57], [-40, -57], [-24, -57]]),
  ...many('palm', [[20, -58], [26, -61], [44, -31], [52, -31]]),
  ...many('hedge', [[-44, -51], [-34, -37], [-34, -60], [-16, -60]]),
  item('hedge', 35.6, -37, TURNED),
  item('fountain', 20, -46),
  item('zellige-wall', 20, -41.8),
  item('zellige-wall', 20, -50.2),
  item('zellige-wall', 15.8, -46, TURNED),
  item('zellige-wall', 24.2, -46, TURNED),
  item('zellige-wall', 26.5, -39),
  item('zellige-wall', -4.6, -45.5, TURNED, TERRACE),
  item('zellige-wall', 4.6, -40.5, TURNED, TERRACE),
  item('zellige-wall', 4.6, -53.5, TURNED),
  item('zellige-wall', 4.6, -63, -0.5),
  ...flags([[-9.5, -36.5], [9.5, -36.5]]),
  ...many('bench', [[-11.2, -43], [10.8, -49]], TURNED),
  ...many('cafe', [[-36, -50], [-28, -51]]),
  // The taxi rank: nose to tail with the three of the course, two doors left open.
  item('taxi', -19.4, -66, EAST + QUARTER),
  item('taxi-door', -32.4, -64.4, 1),
  item('taxi-door', -18.8, -64.4, 1),
  item('taxi-shelter', -30, -62.6),
  item('bin', -23, -63),
  item('totem', -14.5, -64),
  // The way to the car park: its barrier and booth, and cover on the approach.
  item('ticket-post', 39.2, -45.4),
  item('booth', 36.4, -53),
  item('hedge', 45, -56),
  // The deck: cars in most bays, trolley shelters, lamps in rows.
  ...many('sedan', [[64, -42], [80, -42], [88, -36], [72, -58]], 0, DECK),
  ...many('hatch', [[88, -42], [64, -58], [88, -58], [88, -64]], 0, DECK),
  ...many('trolley-shelter', [[96, -33], [59.5, -33]], 0, DECK),
  ...many('lamp', [[68, -39], [84, -39], [68, -61], [84, -61]], 0, DECK),
  item('pallets', 61, -53.2, 0, DECK),
  // South of the deck and on to the rental stop.
  ...many('hedge', [[57, -93], [73, -103.5]]),
  item('cart', 86.5, -86, -0.7),
  item('pallets', 97.5, -91),
  item('pallets', 57, -76),
  item('totem', 62, -98, 0.6),
  // The service road: its yard fence on the south side of the first leg, stacked goods and baggage trains beside both.
  ...many('fence', [[52, 13], [63, 13], [74, 13], [85, 13]]),
  ...many('pallets', [[66, 16.4], [86, 23.6]]),
  item('tractor', 76, 16.4),
  item('cart', 79.2, 16.4),
  item('cart', 82.4, 16.4),
  item('pallets', 96, 23.6),
  ...many('pallets', [[104.6, 8], [104.6, -46]]),
  item('tractor', 105, -5, TURNED),
  item('cart', 105, -8.2, TURNED),
  item('cart', 105, -11.4, TURNED),
  item('container', 107, -22, TURNED),
  item('container', 107, -34, TURNED),
  item('tractor', 105, -57, TURNED),
  item('cart', 105, -60.2, TURNED),
  item('container', 107, -72, TURNED),
  ...many('pallets', [[104.6, -83], [104.6, -95]]),
  ...many('lamp', [[99, -2], [99, -26], [99, -78]]),
  // The car rental: the row of hire cars and the flags at its front.
  ...[79.75, 82.25, 96.5, 99, 101.5, 104].map((x, i) => item(i % 3 === 2 ? 'hatch' : 'sedan', x, -115, QUARTER)),
  ...flags([[76, -103], [76, -108], [76, -113]]),
];
