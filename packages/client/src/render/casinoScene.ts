import { CASINO_BOUNDS, CASINO_HEIGHT, CASINO_WHEEL, CASINO_WHEEL_ORDER, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { createCasinoPeople } from './casinoPeople';
import { buildCasino, casinoAmbient } from './casinoRoom';
import type { Look } from './conditions';
import { GOLD, TONE } from './palaisFurniture';
import { RoomKit } from './palaisKit';
import { createRoomMaterials } from './palaisMaterials';
import { MAX_STEP, lightFigures, type RoomScene } from './palaisScene';
import { CASINO_LAYERS } from './palaisSheet';

export interface Wheel {
  // Radians: how far the wheel has turned, and where the ball is in the room, both seen from above, against the clock.
  turn(wheel: number, ball: number, radius?: number): void;
  // Lays the ball in a pocket.
  rest(pocket: number): void;
}

export interface CasinoScene extends RoomScene {
  wheel: Wheel;
}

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
  return {
    group,
    wheel,
    update(view) {
      const seconds = Math.min(MAX_STEP, Math.max(0, view.seconds));
      materials.update(seconds);
      for (const glow of built.glows) glow.update(seconds);
      if (idle) {
        spinning.rotation.y += seconds * IDLE_TURN;
        wheel.rest(17);
        idle = true;
      }
      people.update({ seconds, viewer: view.viewer, act: null });
    },
    light: lightFigures(materials.figure),
    dispose() {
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
