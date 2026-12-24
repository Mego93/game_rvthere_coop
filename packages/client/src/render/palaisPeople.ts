import { PALAIS_ASK, PALAIS_DANCES, PALAIS_LUIZ, PALAIS_PEOPLE, PALAIS_ROUND, PALAIS_SERVICE, PALAIS_SOLIDS, palaisFloorAt, type DinnerView, type PalaisRole, type RoomPerson, type RoomSolid } from '@lodgy/shared';
import * as THREE from 'three';
import { CrowdExtras, Walker, Wardrobe, costumeLook, seatedAt, walkRate, type ArmPose, type Costume, type Figure, type FigureState, type Held } from './palaisFigures';
import type { Glow } from './palaisGlow';
import type { FollowSpot, RoomMaterials } from './palaisMaterials';
import { createFireTongue } from './palaisFire';
import { actOfPart, cakeShown, dancerGoal, way, type ActFriend, type DancerGoal } from './palaisActing';
import { CAKE_HIGH, cakeGeometry, painted } from './palaisProps';
import { PALAIS_MODELS, roomModel, type RoomModelEntry } from './palaisModels';

// The performers, the staff and the guests of the restaurant, and what each does in every part of the evening.
export const PALAIS_ACTS = ['evening', 'dances', 'fire', 'photo', 'candles', 'waiter', 'finale'] as const;
export type PalaisAct = (typeof PALAIS_ACTS)[number];

const PALE_GOLD = 0xf0dfae;
const dancer = (skin: string, hair: string, face: number, trim: number): Costume => ({
  look: costumeLook({ skin, hair: { style: 'long', colour: hair }, face, shoes: '#c9a050' }), slight: true, bun: true, gown: { colour: PALE_GOLD, trim, sleeve: 2.7 }, band: 0xe0b050,
});
const DANCERS = [dancer('#c08a60', '#1d1512', 1, 0xd9a441), dancer('#8a5a38', '#120d0b', 3, 0xd9a441), dancer('#d9a877', '#3a2015', 2, 0xd9a441), dancer('#a56b43', '#1d1512', 5, 0xd9a441)];
const candleDancer = (skin: string, face: number): Costume => ({ look: costumeLook({ skin, hair: { style: 'long', colour: '#1a1210' }, face, shoes: '#c9a050' }), slight: true, gown: { colour: 0xf4e6c0, trim: 0xb3202e, sleeve: 2.2 }, candles: true });
const CANDLES = [candleDancer('#b57b50', 4), candleDancer('#8a5a38', 1), candleDancer('#d9a877', 3)];
const FIRE: Costume = { look: costumeLook({ skin: '#8a5a38', outfit: 'jacket', top: '#5e0d1c', under: '#1d1a1c', trousers: '#2a1c22', facial: 'beard', hat: 'turban', face: 2 }), loose: true, sash: 0xd9a441, torch: true };
const robed = (skin: string, robe: string, hat: 'fez' | 'turban', facial: 'beard' | 'moustache' | 'none', face: number, sash: number): Costume => ({ look: costumeLook({ skin, robe, hat, facial, face }), sash });
const BAND = [robed('#a56b43', '#e8dcc0', 'fez', 'moustache', 0, 0x9c1020), robed('#c08a60', '#24405e', 'fez', 'none', 3, 0xd9a441), robed('#8a5a38', '#e8dcc0', 'turban', 'beard', 2, 0x1f6a5a), robed('#b57b50', '#24405e', 'fez', 'moustache', 5, 0xd9a441)];
const WHITE_JACKET: Costume = { look: costumeLook({ skin: '#c08a60', outfit: 'suit', top: '#f2ece0', trim: '#2a1c18', under: '#ffffff', trousers: '#1b1a20', hair: { style: 'swept', colour: '#1d1512' }, face: 1 }), bow: 0x16141a };
const BARMAN: Costume = { look: costumeLook({ skin: '#a56b43', outfit: 'cardigan', top: '#5e0d1c', trim: '#d9a441', under: '#f6f0e4', trousers: '#1b1a20', facial: 'moustache', face: 4 }), bow: 0x16141a };
const HOST: Costume = { look: costumeLook({ skin: '#8a5a38', outfit: 'suit', top: '#17503f', trim: '#d9a441', under: '#ffffff', trousers: '#17161c', facial: 'beard', hat: 'fez', face: 5 }), bow: 0xd9a441 };
const PHOTOGRAPHER: Costume = { look: costumeLook({ skin: '#d9a877', outfit: 'jacket', top: '#3c3a36', under: '#c8b48f', trousers: '#4b4438', hair: { style: 'wavy', colour: '#3a2015' }, glasses: 'round', face: 2 }) };

const evening = (skin: string, hair: string, face: number, colour: number, trim: number, bun = true): Costume => ({ look: costumeLook({ skin, hair: { style: 'long', colour: hair }, face, shoes: '#1b1a20' }), slight: true, bun, gown: { colour, trim, sleeve: 1.35 } });
const suited = (skin: string, top: string, face: number, facial: 'none' | 'beard' | 'moustache', hair: 'short' | 'wavy' | 'swept' | 'bald', tone: string, glasses: 'none' | 'round' = 'none'): Costume => ({ look: costumeLook({ skin, top, trim: '#15151c', under: '#f2ece0', trousers: '#1f1d24', face, facial, glasses, hair: { style: hair, colour: tone } }), bow: 0x16141a });
export const GUESTS: readonly Costume[] = [
  suited('#c08a60', '#23283a', 0, 'none', 'swept', '#1d1512'),
  evening('#d9a877', '#3a2015', 1, 0x14604f, 0xe0b050),
  evening('#8a5a38', '#120d0b', 3, 0xa01830, 0xe0b050),
  suited('#a56b43', '#4a1a24', 2, 'beard', 'short', '#1d1512'),
  suited('#e0b48c', '#2e2a26', 4, 'none', 'wavy', '#6b4a2a', 'round'),
  evening('#b57b50', '#1a1210', 5, 0x27407c, 0xd8d8e8, false),
  robed('#8a5a38', '#d8c49a', 'turban', 'beard', 1, 0x9c1020),
  suited('#8a5a38', '#1f4a42', 5, 'moustache', 'bald', '#1d1512'),
  evening('#e0b48c', '#7a4a22', 2, 0xc88a2a, 0xf4e6c0),
];

const arms = (left: ArmPose['left'], right: ArmPose['right']): ArmPose => ({ ...(left ? { left } : {}), ...(right ? { right } : {}) });
const wave = (t: number, speed: number, shift = 0) => Math.sin(t * speed + shift);

export const POSES = {
  // Arms that rise and open in turn.
  grace: (t: number): ArmPose => {
    const a = 0.5 + 0.5 * wave(t, 1.5);
    const b = 0.5 + 0.5 * wave(t, 1.5, 2.2);
    const side = (k: number): readonly [readonly [number, number, number], readonly [number, number, number]] => [[0.95 - 0.35 * k, -0.12 + 0.85 * k, 0.3], [0.85 - 1 * k, 0.12 + 0.85 * k, 0.4 - 0.1 * k]];
    return arms(side(a), side(b));
  },
  open: (t: number): ArmPose => arms([[0.9, -0.25 + 0.08 * wave(t, 2), 0.3], [0.8, 0.35 + 0.2 * wave(t, 2, 1), 0.45]], [[0.9, -0.25 + 0.08 * wave(t, 2, 3), 0.3], [0.8, 0.35 + 0.2 * wave(t, 2, 4), 0.45]]),
  hands: (t: number): ArmPose => arms([[0.35, -0.55 + 0.05 * wave(t, 2.4), 0.8], [-0.1, 0.15 + 0.1 * wave(t, 2.4, 0.5), 0.95]], [[0.35, -0.55 + 0.05 * wave(t, 2.4, 3), 0.8], [-0.1, 0.15 + 0.1 * wave(t, 2.4, 3.5), 0.95]]),
  folded: (): ArmPose => arms([[0.25, -0.95, 0.12], [-0.75, -0.12, 0.65]], [[0.25, -0.95, 0.12], [-0.75, -0.05, 0.65]]),
  oud: (t: number): ArmPose => arms([[0.5, -0.72, 0.42], [0.3, 0.3 + 0.03 * wave(t, 1.7), 0.75]], [[0.5, -0.78, 0.2], [-0.75, -0.12 + 0.05 * wave(t, 13), 0.62]]),
  violin: (t: number): ArmPose => arms([[0.55, -0.35, 0.75], [0.3, 0.3, 0.9]], [[0.7, -0.45, 0.5], [0.05 + 0.3 * wave(t, 3.1), 0.42 - 0.08 * wave(t, 3.1), 0.85]]),
  drum: (t: number): ArmPose => arms([[0.4, -0.85, 0.3], [-0.3, 0.2 + 0.12 * Math.max(0, wave(t, 11)), 0.9]], [[0.35, -0.85, 0.35], [-0.75, 0.12 + 0.12 * Math.max(0, wave(t, 11, 3.14)), 0.9]]),
  tambourine: (t: number): ArmPose => arms([[0.4, -0.7, 0.5], [-0.35, 0.65, 0.6 + 0.12 * wave(t, 9)]], [[0.55, -0.35, 0.65], [-0.05 + 0.1 * wave(t, 9), 0.85, 0.35]]),
  tray: (): ArmPose => arms([[0.3, -0.92, 0.12], [0.15, 0.25, 0.92]], undefined),
  // Both arms out before the chest under something broad.
  carry: (): ArmPose => arms([[0.25, -0.85, 0.45], [-0.15, 0.05, 1]], [[0.25, -0.85, 0.45], [-0.15, 0.05, 1]]),
  camera: (): ArmPose => arms([[0.42, -0.62, 0.62], [-0.42, 0.72, 0.5]], [[0.42, -0.62, 0.62], [-0.42, 0.72, 0.5]]),
  torch: (t: number): ArmPose => arms([[0.5, -0.8, 0.15], [0.4, -0.5, 0.5]], [[0.65, -0.5, 0.45], [0.35 + 0.15 * wave(t, 1.2), 0.75, 0.45]]),
  // The torch before the lips, the other arm flung back.
  breathe: (): ArmPose => arms([[0.85, -0.2, -0.35], [0.9, 0.1, -0.1]], [[0.35, -0.12, 0.9], [-0.25, 0.42, 0.85]]),
  toast: (lift: number): ArmPose => arms(undefined, [[0.28, -0.88 + 0.3 * lift, 0.35], [-0.12 - 0.12 * lift, 0.25 + 0.65 * lift, 0.85 - 0.35 * lift]]),
  talk: (t: number): ArmPose => arms([[0.3, -0.88, 0.25], [0.05 + 0.25 * wave(t, 1.9), 0.2 + 0.25 * wave(t, 2.7), 0.85]], undefined),
} as const;

const held = (name: keyof typeof PALAIS_MODELS, at: Held['at'], turn: Held['turn'], hand?: Held['hand']): Held => ({ name, entry: PALAIS_MODELS[name], at, turn, ...(hand ? { hand } : {}) });
// The turn that lays a thing's y axis along a way.
const pointing = (x: number, y: number, z: number): Held['turn'] => {
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z).normalize()));
  return [e.x, e.y, e.z];
};
const HELD: Partial<Record<PalaisRole, Held>> = {
  oud: { ...held('lute', [-0.2, 0.5, 0.06], [-0.1, 0, -1.2]), scale: 0.86 },
  violin: { ...held('violin', [0.05, 0.88, 0.07], [0, 0, 0]), scale: 0.86, bowed: true },
  drum: { ...held('darbuka', [0.27, 0.58, -0.08], pointing(-0.19, 0.05, 0.3)), scale: 0.9 },
  tambourine: held('tambourine', [0, 0.07, 0.02], [1.35, 0, 0.3], 'right'),
  photographer: held('camera', [0.07, -0.03, 0.05], [0, Math.PI, 0], 'right'),
};

// A round tray with glasses, carried level.
export function trayGeometry(): THREE.BufferGeometry {
  const parts: [THREE.BufferGeometry, number][] = [[new THREE.CylinderGeometry(0.17, 0.155, 0.016, 20), 0xe8c070]];
  for (let i = 0; i < 5; i++) {
    const [x, z] = [Math.sin(i * 1.257) * 0.1, Math.cos(i * 1.257) * 0.1];
    parts.push([new THREE.CylinderGeometry(0.024, 0.017, 0.075, 8).translate(x, 0.046, z), i % 2 ? 0x4f9a4a : 0xb8323c]);
    parts.push([new THREE.TorusGeometry(0.024, 0.003, 4, 10).rotateX(Math.PI / 2).translate(x, 0.084, z), 0xffd070]);
  }
  return painted(parts);
}
export const heldTray = (geometry: THREE.BufferGeometry): Held => ({ name: 'tray', geometry, at: [0, 0.05, 0.03], turn: [0, 0, 0], hand: 'left' });

const SEATS: Readonly<Record<string, number>> = { 'palais.guestChair': 0.45, 'palais.stool': 0.38, 'palais.divan': 0.4, 'palais.banquette': 0.4, 'casino.sofa': 0.4, 'casino.stool': 0.46, 'casino.barStool': 0.6 };
// The height of what is under someone who sits.
export function seatUnder(solids: readonly RoomSolid[], x: number, z: number): number {
  const s = solids.find((entry) => entry.key in SEATS && Math.abs(x - entry.x) <= entry.w / 2 && Math.abs(z - entry.z) <= entry.d / 2);
  if (!s) throw new Error(`nobody can sit at ${x}, ${z}`);
  return SEATS[s.key]!;
}

const LITE_GUESTS = 6;
// Farther than this figures move every other frame, on a phone much less.
const NEAR = { full: 13, lite: 8 } as const;
const BREATH = { every: 4.6, lasts: 1.5 } as const;
const WAIT = 3.5;
const angleTo = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(from.x - to.x, from.z - to.z);
// Between the great room and the table everyone goes through the middle of the arch.
const isRound = (at: { z: number }): boolean => at.z > 0.9;
// The corner of the round that comes next for one who walks on it.
const nextRound = (at: { x: number; z: number }): number => {
  const here = new THREE.Vector2(at.x, at.z);
  const far = PALAIS_ROUND.map(([x, z], i) => {
    const from = new THREE.Vector2(x, z);
    const [nx, nz] = PALAIS_ROUND[(i + 1) % PALAIS_ROUND.length]!;
    const way = new THREE.Vector2(nx, nz).sub(from);
    const share = Math.min(1, Math.max(0, here.clone().sub(from).dot(way) / way.lengthSq()));
    return from.addScaledVector(way, share).distanceTo(here);
  });
  return (far.indexOf(Math.min(...far)) + 1) % PALAIS_ROUND.length;
};
const through = (from: { z: number }, to: { z: number }): (readonly [number, number])[] => {
  const way = [[0, -6.4], [0, -4.4]] as const;
  return from.z < -5.3 && to.z > -5.3 ? [...way] : from.z > -5.3 && to.z < -5.3 ? [...way].reverse() : [];
};

export interface RoomPeople<Act> {
  update(view: { seconds: number; viewer: { x: number; z: number }; act: Act; dinner?: DinnerView | null; friends?: readonly ActFriend[] }): void;
  // The photographer's flash goes off now.
  flash?(): void;
  // Who the follow spots are on, and where the breath of fire throws its light.
  lit?(): readonly FollowSpot[];
  glare?(): { x: number; y: number; z: number; strength: number };
  // Where everything burns that someone carries.
  flames(): THREE.Vector3[];
  dispose(): void;
}

interface Member {
  person: RoomPerson<PalaisRole>;
  nth: number;
  figure: Figure;
  walker: Walker;
  act: PalaisAct | null;
  // Seconds in this act, spent waiting, and owed to a figure that rests its pose.
  time: number;
  wait: number;
  owed: number;
  leg: number;
  // A dancer's errand during a wave of invitations.
  goal: DancerGoal | null;
}

export function createPalaisPeople(group: THREE.Group, material: THREE.Material, { lite, model }: { lite: boolean; model?: RoomMaterials['model'] }): RoomPeople<PalaisAct> {
  const wardrobe = new Wardrobe(material);
  const tray = trayGeometry();
  const looks = new Map<string, THREE.Material>();
  const materialOf = (entry?: RoomModelEntry) => {
    if (!entry || !model) return material;
    let found = looks.get(entry.file);
    if (!found) {
      const file = roomModel(entry);
      found = model(file?.map ?? null, file?.cutout ?? false, entry.tint, entry.gloss, entry.metal, 0.02);
      looks.set(entry.file, found);
    }
    return found;
  };
  const costume = (role: PalaisRole, nth: number): Costume => {
    switch (role) {
      case 'dancer': return DANCERS[nth % DANCERS.length]!;
      case 'candle': return CANDLES[nth % CANDLES.length]!;
      case 'fire': return FIRE;
      case 'oud': return BAND[0]!;
      case 'violin': return BAND[1]!;
      case 'drum': return BAND[2]!;
      case 'tambourine': return BAND[3]!;
      case 'waiter': return WHITE_JACKET;
      case 'photographer': return PHOTOGRAPHER;
      case 'host': return HOST;
      case 'barman': return BARMAN;
      case 'guest': return GUESTS[nth % GUESTS.length]!;
    }
  };
  const members: Member[] = [];
  let guests = 0;
  // Those at the table's own side of the arch are seen first, so a phone keeps them.
  const list = lite ? [...PALAIS_PEOPLE].sort((a, b) => b.at.z - a.at.z) : PALAIS_PEOPLE;
  for (const person of list) {
    if (lite && person.role === 'guest' && ++guests > LITE_GUESTS) continue;
    const nth = Number(person.id.replace(/\D+/g, ''));
    const thing = person.role === 'waiter' ? heldTray(tray) : HELD[person.role];
    const figure = wardrobe.figure(person.id, costume(person.role, nth), person.seated, thing ? { held: thing, material: materialOf(thing.entry) } : undefined);
    if (!figure) continue;
    group.add(figure.root);
    members.push({ person, nth, figure, walker: new Walker(person.at, person.role === 'candle' ? 0.62 : 0.95), act: null, time: nth * 1.7, wait: 0, owed: 0, leg: 0, goal: null });
  }
  const extras = new CrowdExtras(group, members.length, 112);
  let clock = 0;
  let flash = 0;
  // When the last flash went off.
  let flashAt = -1;
  const FLASH = 0.14;
  let follow: FollowSpot[] = [];
  const glare = { x: 0, y: 0, z: 0, strength: 0 };
  const fire = createFireTongue();
  group.add(fire.mesh);
  let dinner: DinnerView | null = null;
  let friends: readonly ActFriend[] = [];
  const cake = new THREE.Mesh(cakeGeometry(), material);
  cake.name = 'cake';
  cake.visible = false;
  group.add(cake);
  // Where the waiter comes in from with the cake.
  const DOOR = { x: 0, z: -4.4 };

  // Through the arch and round the table.
  const errand = (from: { x: number; z: number }, to: { x: number; z: number }): (readonly [number, number])[] => {
    const arch = through(from, to);
    const last = arch[arch.length - 1];
    return [...arch, ...way(last ? { x: last[0], z: last[1] } : from, to)];
  };

  const send = (m: Member, x: number, z: number) => m.walker.go([...through(m.walker, { z }), [x, z]]);

  // Sets out for wherever the new act wants this one.
  const begin = (m: Member, act: PalaisAct) => {
    const { person, nth, walker } = m;
    const home = () => send(m, person.at.x, person.at.z);
    if (person.role === 'dancer') {
      const pair = PALAIS_DANCES[nth];
      if ((act === 'dances' || act === 'finale') && pair) send(m, pair.dancer.x, pair.dancer.z);
      else home();
    } else if (person.role === 'candle') {
      if (act === 'candles' || act === 'finale') {
        // One after another onto the way round the table; one who is on it already goes on.
        m.leg = isRound(walker) ? nextRound(walker) - 1 : 0;
        walker.go([...through(walker, { z: 0 }), PALAIS_ROUND[(m.leg + 1) % PALAIS_ROUND.length]!]);
      } else if (isRound(walker)) {
        // On round to the side of the arch, behind the others.
        const next = nextRound(walker);
        const rest = [...PALAIS_ROUND, ...PALAIS_ROUND].slice(next, (next <= 1 ? 1 : 1 + PALAIS_ROUND.length) + 1);
        walker.go([...rest, ...through({ z: 0 }, person.at), [person.at.x, person.at.z]]);
      } else home();
    } else if (person.role === 'waiter') {
      if (act === 'waiter') walker.go(errand(walker, PALAIS_ASK.waiter));
      else if (act === 'finale') {
        [walker.x, walker.z] = [DOOR.x, DOOR.z];
        walker.go(errand(DOOR, PALAIS_LUIZ.cake));
      }
    } else if (person.role === 'photographer') {
      if (act === 'photo') walker.go(errand(walker, PALAIS_ASK.photographer));
      else home();
    } else if (person.role === 'fire') {
      if (act === 'fire') send(m, PALAIS_ASK.fire.x, PALAIS_ASK.fire.z);
      else home();
    }
  };

  const moving = (m: Member, seconds: number, act: PalaisAct): FigureState => {
    const { person, walker, nth } = m;
    const t = m.time;
    if (person.role === 'candle' && (act === 'candles' || act === 'finale') && walker.arrived) {
      m.leg += 1;
      walker.go([PALAIS_ROUND[(m.leg + 1) % PALAIS_ROUND.length]!]);
    }
    if (person.role === 'candle' && walker.z < -5.3 && m.time < nth * 2.6 + 0.1) walker.moving = false;
    else if (person.role === 'waiter' && walker.arrived && act !== 'waiter' && act !== 'finale') {
      m.wait += seconds;
      if (m.wait > WAIT) {
        m.wait = 0;
        m.leg = (m.leg + 1) % PALAIS_SERVICE.length;
        walker.go([PALAIS_SERVICE[m.leg]!]);
      }
      walker.update(0);
    } else walker.update(seconds);
    const { x, z } = walker;
    const state: FigureState = { x, z, y: palaisFloorAt(x, z) ?? person.at.y, yaw: walker.yaw, clip: walker.moving ? 'walk' : 'idle', rate: walker.moving ? walkRate(walker.speed) : 1 };
    const rest = () => walker.turn(person.at.yaw, seconds * 3);
    switch (person.role) {
      case 'dancer': {
        const pair = PALAIS_DANCES[nth];
        const goal = m.goal;
        if (walker.moving) state.arms = POSES.open(t);
        else if (goal && goal.kind === 'invite') {
          walker.turn(goal.yaw, seconds * 4);
          state.arms = { right: [[0.25, -0.55, 0.8], [0, 0.1 + 0.05 * wave(t, 2), 1]] };
        } else if (goal && goal.kind === 'dance') {
          walker.turn(goal.yaw + Math.sin(t * 2.6) * 0.35, seconds * 4);
          state.x += Math.sin(t * 2.6) * 0.08;
          state.arms = POSES.hands(t);
          state.clip = 'dance';
          state.rate = 0.7;
        } else if (pair && (act === 'dances' || act === 'finale')) {
          walker.turn(angleTo(pair.dancer, pair.friend) + Math.sin(t * 1.2) * 0.22, seconds * 3);
          state.x += Math.sin(t * 1.2) * 0.05;
          state.arms = act === 'dances' ? POSES.hands(t) : POSES.grace(t);
          state.clip = 'dance';
          state.rate = 0.45;
        } else if (act === 'evening') {
          rest();
          state.arms = nth < 2 ? POSES.open(t * 0.7) : POSES.folded();
          state.x += Math.sin(t * 0.9) * 0.04;
        } else {
          // Every few seconds a full turn, with the arms up and the skirt wide.
          const beat = (t + nth * 1.3) % 6;
          if (beat < 2.6) walker.yaw += seconds * 4.83;
          else rest();
          state.arms = POSES.grace(t);
        }
        break;
      }
      case 'candle':
        state.level = true;
        state.arms = POSES.open(t);
        if (!walker.moving) rest();
        break;
      case 'fire': {
        if (!walker.moving) rest();
        const beat = t % BREATH.every;
        const at = !walker.moving && (act === 'fire' || act === 'finale') && beat < BREATH.lasts + 0.5;
        state.arms = at ? POSES.breathe() : POSES.torch(t);
        state.tilt = at ? 0.35 : 0;
        break;
      }
      case 'waiter':
        state.arms = act === 'finale' ? POSES.carry() : POSES.tray();
        state.level = act === 'finale';
        if (walker.moving) break;
        if (act === 'waiter') walker.turn(PALAIS_ASK.waiter.yaw, seconds * 4);
        else if (act === 'finale') walker.turn(PALAIS_LUIZ.cake.yaw, seconds * 4);
        else if (m.leg === 2) walker.turn(Math.PI, seconds * 4);
        break;
      case 'photographer':
        if (!walker.moving) {
          if (act === 'photo') walker.turn(PALAIS_ASK.photographer.yaw, seconds * 4);
          else rest();
        }
        state.arms = POSES.camera();
        break;
      case 'host':
        rest();
        state.arms = POSES.folded();
        break;
      case 'barman':
        rest();
        state.x = person.at.x;
        state.z = person.at.z + Math.sin(t * 0.25) * 0.5;
        state.arms = { left: [[0.3, -0.8, 0.45], [-0.1 + 0.25 * wave(t, 4), -0.18, 0.9]], right: [[0.3, -0.85, 0.35], [-0.2, 0.1, 0.9]] };
        break;
      default:
        rest();
        state.arms = nth % 2 ? POSES.toast(Math.max(0, wave(t, 0.7)) ** 3) : POSES.talk(t);
    }
    state.yaw = walker.yaw;
    return state;
  };

  const sitting = (m: Member, act: PalaisAct): FigureState => {
    const { person, nth, time: t } = m;
    const state: FigureState = { ...seatedAt(person.at, seatUnder(PALAIS_SOLIDS, person.at.x, person.at.z)), clip: 'sit' };
    // They play all evening, livelier while somebody dances.
    const beat = act === 'evening' ? t * 0.7 : t;
    switch (person.role) {
      case 'oud': state.arms = POSES.oud(beat); break;
      case 'violin': state.arms = POSES.violin(beat); break;
      case 'drum': state.arms = POSES.drum(beat); break;
      case 'tambourine': state.arms = POSES.tambourine(beat); break;
      default: {
        const mood = (t * 0.12 + nth * 0.37) % 1;
        if (mood < 0.3) state.arms = POSES.toast(Math.sin((mood / 0.3) * Math.PI) ** 2);
        else if (mood > 0.62) state.arms = POSES.talk(t);
      }
    }
    return state;
  };

  const spot = new THREE.Vector3();
  const followed = (act: PalaisAct): FollowSpot[] => {
    const at = (x: number, z: number, radius: number, strength: number, pool = false): FollowSpot => ({ x, z, radius, strength, pool });
    const out: FollowSpot[] = [];
    if (act === 'finale') {
      out.push(at(PALAIS_LUIZ.finale.x, PALAIS_LUIZ.finale.z, 1.4, 1.35, true));
      if (cake.visible) out.push(at(cake.position.x, cake.position.z, 1.1, 0.8));
    }
    const wave = dinner?.wave;
    // One pool for each pair, wide enough for both.
    const paired = new Set<Member>();
    for (const m of members) {
      if (m.goal?.kind !== 'dance' || !wave) continue;
      const pair = PALAIS_DANCES.find((d) => Math.hypot(d.dancer.x - m.goal!.x, d.dancer.z - m.goal!.z) < 0.1);
      if (!pair) continue;
      paired.add(m);
      out.push(at((pair.friend.x + pair.dancer.x) / 2, (pair.friend.z + pair.dancer.z) / 2, 1.7, 0.8, true));
    }
    if (act === 'finale' || act === 'candles') {
      for (const m of members) {
        const { role } = m.person;
        if (paired.has(m) || (role !== 'candle' && !(role === 'dancer' && act === 'finale'))) continue;
        out.push(at(m.figure.root.position.x, m.figure.root.position.z, 0.95, 0.5));
      }
    }
    if (act === 'finale') {
      // The fire-eater, and one broad pool over the band.
      const band = members.filter((m) => m.person.role === 'oud' || m.person.role === 'violin' || m.person.role === 'drum' || m.person.role === 'tambourine');
      for (const m of members) if (m.person.role === 'fire') out.push(at(m.figure.root.position.x, m.figure.root.position.z, 1, 0.5));
      if (band.length > 0) out.push(at(band.reduce((sum, m) => sum + m.person.at.x, 0) / band.length, band.reduce((sum, m) => sum + m.person.at.z, 0) / band.length, 2.6, 0.35));
    }
    return out;
  };
  const burning = () => members.flatMap((m) => m.figure.flames());
  return {
    flash() {
      flashAt = clock;
    },
    lit: () => follow,
    glare: () => glare,
    update(view) {
      const { seconds, viewer } = view;
      dinner = view.dinner ?? null;
      friends = view.friends ?? [];
      const act = dinner ? actOfPart(dinner.part) : view.act;
      clock += seconds;
      const glows: Glow[] = [];
      const add = (kind: Glow['kind'], p: { x: number; y: number; z: number }, size: number, colour: number, strength: number) => glows.push({ kind, x: p.x, y: p.y, z: p.z, size, colour, strength });
      const near = NEAR[lite ? 'lite' : 'full'];
      members.forEach((m, i) => {
        if (m.act !== act) {
          const first = m.act === null;
          m.act = act;
          m.time = first ? m.time : 0;
          begin(m, act);
        }
        m.time += seconds;
        m.owed += seconds;
        if (m.person.role === 'dancer' && m.nth < PALAIS_DANCES.length) {
          const goal = dinner?.wave ? dancerGoal(m.nth, dinner, friends) : null;
          const to = goal ?? m.person.at;
          // Sets out again only when the errand changes.
          if (goal?.kind !== m.goal?.kind || (goal && m.goal && Math.hypot(goal.x - m.goal.x, goal.z - m.goal.z) > 0.05)) {
            m.goal = goal;
            if (goal) m.walker.go(errand(m.walker, to));
            else begin(m, act);
          }
        }
        const far = Math.hypot(m.figure.root.position.x - viewer.x, m.figure.root.position.z - viewer.z);
        const every = far < near ? 1 : lite ? 4 : 2;
        if (every > 1 && m.owed > 0 && m.figure.root.position.lengthSq() > 0 && (Math.floor(clock * 60) + i) % every !== 0 && m.owed < 0.12) return;
        m.figure.set(m.person.seated ? sitting(m, act) : moving(m, m.owed, act), m.owed);
        m.owed = 0;
      });
      for (const m of members) {
        const { role } = m.person;
        for (const p of m.figure.flames()) {
          if (role === 'candle') add('flame', p, 0.12, 0xffa84a, 1.6);
          else {
            add('flame', { ...p, x: p.x, y: p.y - 0.05, z: p.z }, 0.42, 0xff8a2c, 1.6);
            add('halo', p, 1.3, 0xff7a2a, 0.4);
          }
        }
        if (role === 'candle') {
          const p = m.figure.headAt(spot);
          add('halo', { x: p.x, y: p.y + 0.25, z: p.z }, 1.2, 0xffa84a, 0.24);
        }
        if (role === 'fire') {
          const beat = (m.time % BREATH.every) - 0.35;
          const breathing = !m.walker.moving && (act === 'fire' || act === 'finale') && beat > 0 && beat < BREATH.lasts;
          const torch = m.figure.flames()[0];
          if (breathing && torch) {
            const [dx, dz] = [-Math.sin(m.walker.yaw), -Math.cos(m.walker.yaw)];
            // Out fast, held, then drawn in.
            const blow = Math.min(1, beat / 0.2) * Math.min(1, (BREATH.lasts - beat) / 0.45);
            const reach = 0.5 + 1.15 * Math.min(1, beat / 0.35);
            fire.set(torch, { x: dx * reach, y: reach * 0.28, z: dz * reach }, blow, seconds);
            for (let i = 0; i < 9; i++) {
              const age = (clock * 1.9 + i / 9) % 1;
              const along = reach * (0.55 + age * 0.75);
              const off = Math.sin(i * 7.3) * age * 0.34;
              add('point', { x: torch.x + dx * along - dz * off, y: torch.y + along * 0.3 + Math.sin(i * 3.1) * age * 0.3, z: torch.z + dz * along + dx * off }, 0.05 * (1 - age) + 0.015, 0xffb040, 2 * blow);
            }
            const flicker = 0.75 + 0.15 * Math.sin(clock * 27) + 0.1 * Math.sin(clock * 43);
            add('halo', { x: torch.x + dx * reach * 0.55, y: torch.y + reach * 0.16, z: torch.z + dz * reach * 0.55 }, 1.1, 0xff7a20, 0.12 * blow * flicker);
            Object.assign(glare, { x: torch.x + dx * reach * 0.6, y: torch.y + 0.3, z: torch.z + dz * reach * 0.6, strength: blow * flicker * 0.85 });
          } else {
            fire.set(glare, glare, 0, seconds);
            glare.strength = 0;
          }
        }
        if (role === 'photographer') {
          if ((act === 'photo' && !m.walker.moving) || act === 'finale') {
            const next = flash + seconds;
            const every = act === 'photo' ? 3.7 : 7.3;
            if (next >= every) flashAt = clock;
            flash = next % every;
          }
          const age = clock - flashAt;
          if (flashAt >= 0 && age < FLASH) {
            // Before the lens, where the camera itself does not hide it; it fades as soon as it is out.
            const at = (m.figure.held ?? m.figure.root).getWorldPosition(spot);
            add('halo', { x: at.x - Math.sin(m.walker.yaw) * 0.3, y: at.y + 0.05, z: at.z - Math.cos(m.walker.yaw) * 0.3 }, 1.7, 0xe8f0ff, 1.15 * (1 - age / FLASH));
          }
        }
        if (role === 'waiter') {
          const carried = dinner ? cakeShown(dinner.part) : act === 'finale';
          cake.visible = carried;
          if (m.figure.held) m.figure.held.visible = !carried;
          if (carried) {
            const { x, z, yaw } = m.walker;
            const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
            cake.position.set(x + fx * 0.42, (palaisFloorAt(x, z) ?? 0) + 0.92, z + fz * 0.42);
            const top = cake.position.y + CAKE_HIGH;
            for (let i = 0; i < 3; i++) {
              const [sx, sz] = [cake.position.x + Math.sin(i * 2.1) * 0.05, cake.position.z + Math.cos(i * 2.1) * 0.05];
              add('flame', { x: sx, y: top + 0.04, z: sz }, 0.1, 0xfff0b0, 2);
              // Sparks that fly and die.
              for (let k = 0; k < 7; k++) {
                const age = (clock * 2.3 + k / 7 + i * 0.31) % 1;
                const a = k * 2.39 + i * 2 + Math.floor(clock * 2.3 + k / 7) * 1.7;
                add('halo', { x: sx + Math.sin(a) * age * 0.17, y: top + 0.08 + age * 0.22 - age * age * 0.16, z: sz + Math.cos(a) * age * 0.17 }, 0.07 * (1 - age) + 0.02, 0xffe08a, 2.2);
              }
            }
            add('halo', { x: cake.position.x, y: top + 0.1, z: cake.position.z }, 1.6, 0xffc060, 0.5);
          }
        }
      }
      follow = followed(act);
      extras.update(members.filter((m) => !m.person.seated).map((m) => m.figure.root.position), glows, seconds);
    },
    flames: burning,
    dispose() {
      for (const m of members) m.figure.dispose();
      members.length = 0;
      wardrobe.dispose();
      tray.dispose();
      cake.geometry.dispose();
      cake.removeFromParent();
      fire.dispose();
      extras.dispose();
    },
  };
}
