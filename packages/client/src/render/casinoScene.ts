import { CASINO_BOUNDS, CASINO_CLOTH, CASINO_HEIGHT, CASINO_TABLE, CASINO_WHEEL, CASINO_WHEEL_ORDER, CASINO_WHEEL_SECONDS, CASINO_RESULT_SECONDS, payout, type BuiltCourse, type CasinoView, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { CHIP, cellOf, chipsFor, spinAt } from './casinoActing';
import { createCasinoPeople } from './casinoPeople';
import { buildCasino, casinoAmbient } from './casinoRoom';
import type { Look } from './conditions';
import { GOLD, TONE } from './palaisFurniture';
import { createDinnerFriends, createLuizGuest } from './palaisFriends';
import { RoomKit } from './palaisKit';
import { createRoomMaterials } from './palaisMaterials';
import { MAX_STEP, lightFigures, type RoomScene, type RoomView } from './palaisScene';
import { painted } from './palaisProps';
import { CASINO_LAYERS } from './palaisSheet';

export interface Wheel {
  // Radians: how far the wheel has turned, and where the ball is in the room, both seen from above, against the clock.
  turn(wheel: number, ball: number, radius?: number): void;
  // Lays the ball in a pocket.
  rest(pocket: number): void;
}

export interface CasinoScene extends Omit<RoomScene, 'update' | 'flash' | 'lit'> {
  // With `casino` the wheel and the chips follow the game; `luizGuest` when nobody plays Luiz.
  update(view: RoomView & { casino?: CasinoView | null; luizGuest?: boolean }): void;
  wheel: Wheel;
}

export const CHIP_COLOURS: Readonly<Record<CharacterId, number>> = { sounile: 0x2f9e5a, rafael: 0xd8382e, nandan: 0x2a6fd0, alexander: 0x8a3fc0, luiz: 0xf0b428, huu: 0xf2ece0 };

const SLICE = (Math.PI * 2) / CASINO_WHEEL_ORDER.length;
// Across the dish: share of the radius and height, always clear of the cloth under it.
const DISH = [[0, 0.02], [0.24, 0.014], [0.52, 0.004], [0.56, -0.007], [0.76, -0.007], [0.78, 0.002], [1, 0.012]] as const;
// The bowl's slope goes on from the edge of the dish.
const BOWL = [...DISH, [1.1, 0.075]] as const;
const BALL = 0.013;
const surface = (share: number): number => {
  const i = Math.max(1, BOWL.findIndex(([at]) => at >= Math.min(1.1, share)));
  const [[a, low], [b, high]] = [BOWL[i - 1]!, BOWL[i]!];
  return low + ((high - low) * Math.min(1, (share - a) / (b - a)));
};
const POCKET_RADIUS = CASINO_WHEEL.radius * 0.66;
// Radians a second when nobody plays.
const IDLE_TURN = 0.25;

export function createCasinoScene(_course: BuiltCourse, { lite }: { lite: boolean }): CasinoScene {
  const group = new THREE.Group();
  group.name = 'casino';
  const materials = createRoomMaterials(CASINO_LAYERS, { z0: 0, z1: 0, y: 0 }, lite);
  const kit = new RoomKit(materials);
  buildCasino(kit);
  const b = CASINO_BOUNDS;
  materials.light({ bounds: { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y0: -0.2, y1: CASINO_HEIGHT + 0.2 }, cell: lite ? 0.45 : 0.26, lamps: kit.lamps, walls: kit.blocks, ambient: casinoAmbient });
  const built = kit.flush(group);

  // The wheel turns, so it is a drawing of its own; its picture has the first pocket to the north.
  const spinning = new THREE.Group();
  spinning.name = 'roulette-wheel';
  spinning.position.set(CASINO_WHEEL.x, CASINO_WHEEL.y, CASINO_WHEEL.z);
  const wheelKit = new RoomKit(materials);
  wheelKit.zone('wheel', null, () => {
    const r = CASINO_WHEEL.radius * 0.98;
    const sides = lite ? 37 : 74;
    // A dish: high rim, low pockets, a raised middle.
    wheelKit.add(dish(r, sides), { layer: 'wheel', gloss: 0.55 }, 0xffffff);
    wheelKit.lathe([[0.075, 0.012], [0.05, 0.03], [0.02, 0.05], [0.028, 0.07], [0.018, 0.085], [0.03, 0.1], [0, 0.115]], GOLD, TONE.gold, 0, 0, 0, 16);
    for (let i = 0; i < 4; i++) {
      const [x, z] = [Math.sin((i * Math.PI) / 2), Math.cos((i * Math.PI) / 2)];
      wheelKit.rod([0, 0.06, 0], [x * 0.11, 0.055, z * 0.11], 0.007, GOLD, TONE.gold);
      wheelKit.ball(0.014, GOLD, TONE.gold, x * 0.11, 0.055, z * 0.11);
    }
  });
  const wheelDrawn = wheelKit.flush(spinning);
  const ballKit = new RoomKit(materials);
  const ball = new THREE.Group();
  ball.name = 'roulette-ball';
  ballKit.zone('ball', null, () => ballKit.ball(BALL, { layer: 'plain', gloss: 0.9, glow: 0.2 }, 0xffffff));
  const ballDrawn = ballKit.flush(ball);
  // Both move, so their meshes follow them.
  for (const moving of [spinning, ball]) moving.traverse((node) => void (node.matrixAutoUpdate = true));
  group.add(spinning, ball);

  let idle = true;
  const wheel: Wheel = {
    turn(angle, at, radius = POCKET_RADIUS) {
      idle = false;
      spinning.rotation.y = angle;
      const height = surface(radius / (CASINO_WHEEL.radius * 0.98)) + BALL;
      ball.position.set(CASINO_WHEEL.x - Math.sin(at) * radius, CASINO_WHEEL.y + height, CASINO_WHEEL.z - Math.cos(at) * radius);
    },
    rest(pocket) {
      const place = Math.max(0, CASINO_WHEEL_ORDER.indexOf(pocket));
      // Clockwise from above is a turn to the right.
      wheel.turn(spinning.rotation.y, spinning.rotation.y - place * SLICE);
    },
  };
  wheel.rest(17);
  idle = true;

  const people = createCasinoPeople(group, materials.figure, { lite });
  // One disc drawn as often as there are chips, and a ring that marks the winning cell.
  const disc = painted([[new THREE.CylinderGeometry(CHIP.radius, CHIP.radius, CHIP.high * 0.85, 14), 0xffffff]]);
  const chips = new THREE.InstancedMesh(disc, materials.figure, 48);
  chips.name = 'chips';
  chips.frustumCulled = false;
  chips.count = 0;
  const ringGeometry = painted([[new THREE.TorusGeometry(0.05, 0.006, 5, 24).rotateX(Math.PI / 2), 0xffd36a]]);
  const ring = new THREE.Mesh(ringGeometry, materials.figure);
  ring.name = 'winner';
  ring.visible = false;
  group.add(chips, ring);
  const decor = group.getObjectByName('stakes-solid');
  const relight = lightFigures(materials.figure);
  const luiz = createLuizGuest(group, relight);
  const acting = createDinnerFriends();
  const colour = new THREE.Color();
  const matrix = new THREE.Matrix4();
  let clock = 0;
  // Where the wheel stood when the spin began, and the number the ball last came to.
  let from = 0;
  let rolling = false;
  let last = 17;
  let played = false;

  const roll = (view: CasinoView, seconds: number) => {
    const { phase, drawn } = view;
    if ((phase === 'wheel' || phase === 'result') && drawn !== undefined) {
      if (!rolling) from = spinning.rotation.y;
      rolling = true;
      last = drawn;
      const t = phase === 'wheel' ? CASINO_WHEEL_SECONDS - view.left : CASINO_WHEEL_SECONDS + CASINO_RESULT_SECONDS - view.left;
      const at = spinAt(t, drawn);
      wheel.turn(from + at.wheel, from + at.ball, at.share * CASINO_WHEEL.radius);
    } else {
      rolling = false;
      spinning.rotation.y += seconds * IDLE_TURN;
      wheel.rest(last);
    }
  };
  const stack = (view: CasinoView | null) => {
    const shown = view && view.phase !== 'board' ? view.bets : {};
    // Lost stakes are raked in shortly after the ball comes to rest.
    const raked = view?.phase === 'result' && view.left < CASINO_RESULT_SECONDS - 1.5;
    const bets = Object.fromEntries(Object.entries(shown).filter(([, bet]) => !raked || payout(bet!, view!.drawn!) > 0));
    const all = chipsFor(bets);
    all.forEach((chip, i) => {
      chips.setMatrixAt(i, matrix.makeTranslation(chip.x, chip.y, chip.z));
      chips.setColorAt(i, colour.setHex(CHIP_COLOURS[chip.id]));
    });
    chips.count = all.length;
    chips.instanceMatrix.needsUpdate = true;
    if (chips.instanceColor) chips.instanceColor.needsUpdate = true;
    const cell = view?.phase === 'result' && view.drawn !== undefined ? CASINO_CLOTH.find((c) => c.cell === cellOf({ kind: 'number', number: view.drawn, amount: 1 })) : undefined;
    ring.visible = cell !== undefined;
    if (cell) ring.position.set(cell.x, CASINO_TABLE.h + 0.008, cell.z);
  };
  return {
    group,
    wheel,
    update(view) {
      const seconds = Math.min(MAX_STEP, Math.max(0, view.seconds));
      clock += seconds;
      materials.update(seconds);
      for (const glow of built.glows) glow.update(seconds);
      const game = view.casino ?? null;
      if (decor) decor.visible = game === null;
      stack(game);
      luiz.casino(game !== null && view.luizGuest === true, acting, seconds, clock);
      if (game) roll(game, seconds);
      else if (idle || played) {
        rolling = false;
        spinning.rotation.y += seconds * IDLE_TURN;
        wheel.rest(last);
        idle = true;
      }
      played = game !== null;
      people.update({ seconds, viewer: view.viewer, act: null });
    },
    light: relight,
    dispose() {
      luiz.dispose();
      chips.dispose();
      disc.dispose();
      ringGeometry.dispose();
      chips.removeFromParent();
      ring.removeFromParent();
      people.dispose();
      wheelDrawn.dispose();
      ballDrawn.dispose();
      built.dispose();
      materials.dispose();
      group.clear();
    },
  };
}

// A disc with rings, so that it can dip where the pockets are.
function dish(r: number, sides: number): THREE.BufferGeometry {
  const at: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  DISH.forEach(([share, y], ring) => {
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const [x, z] = [Math.sin(a) * share, -Math.cos(a) * share];
      at.push(x * r, y, z * r);
      uv.push(0.5 + x * 0.5, 0.5 - z * 0.5);
      if (ring > 0 && i < sides) {
        const b = ring * (sides + 1) + i;
        index.push(b, b + 1, b - sides - 1, b + 1, b - sides, b - sides - 1);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Night outside; the room brings its own light.
export function casinoLook(look: Look): Look {
  return {
    ...look, sky: 0x060a14, sunColour: 0xffd9a0, sunIntensity: 0.1, ambient: 0.4, environmentIntensity: 0.25, backgroundIntensity: 0.1, hdriBackground: false, exposure: 1, rain: false, headlights: false, playerLights: false,
    fog: { colour: 0x060a14, near: 60, far: 300 },
  };
}
