import { VILLA_BUILDING_WALLS, VILLA_FLOOR, VILLA_HOUSE_RECT, VILLA_SOLIDS, VILLA_WALL_HEIGHT } from '@lodgy/shared';
import * as THREE from 'three';
import { BIG_ROOM, CEILING_LAMPS, TRAY } from './villaHouse';
import type { MaterialName } from './villaMaterials';

// The light and shade of the rooms, baked into vertex colours once: one set for the day and one for the night.
export const BAKED: readonly MaterialName[] = ['floorLiving', 'floorWing', 'renderInside', 'ceiling', 'velvet', 'curtain', 'linen', 'cabinet', 'chair'];
// Triangles are split until no edge is longer than this, so that there are vertices to carry the light.
const EDGE = 0.45;
const H = VILLA_HOUSE_RECT;
const LOW = VILLA_WALL_HEIGHT - BIG_ROOM.drop;
// Where daylight comes in: the doors and the windows that rooms have behind their glass.
const DAYLIGHT: readonly (readonly [number, number])[] = [
  [-27.5, -2], [-7.5, -2], [2.5, -2], [10, -7.5], [-32, -2], [-21.5, -2], [-16.5, -2], [-12, -2], [10, -18], [10, -13], [-12.85, -7.3], [-12.85, -3.9],
];
const THINGS_ON_FLOOR = VILLA_SOLIDS.filter((s) => s.h > 0.3 && s.floor === VILLA_FLOOR.house && s.x > H.x0 && s.x < H.x1 && s.z > H.z0 && s.z < H.z1);

const smooth = (d: number, reach: number) => Math.exp(-Math.max(0, d) / reach);
const inHouse = (x: number, y: number, z: number) => x > H.x0 - 0.2 && x < H.x1 + 0.2 && z > H.z0 - 0.2 && z < H.z1 + 0.05 && y < VILLA_WALL_HEIGHT + 0.01;

// How far (x, z) is from the walls a surface could meet: all of them for a floor or ceiling, only those crossing it for a wall.
function toWall(x: number, z: number, nx: number, nz: number): number {
  let near = 9;
  for (const { center: c, halfExtents: e } of VILLA_BUILDING_WALLS) {
    const alongX = e.x > e.z;
    if (Math.abs(nx) > 0.7 && !alongX) continue;
    if (Math.abs(nz) > 0.7 && alongX) continue;
    near = Math.min(near, Math.hypot(Math.max(0, Math.abs(x - c.x) - e.x), Math.max(0, Math.abs(z - c.z) - e.z)));
  }
  return near;
}

export function lightAt(p: THREE.Vector3, n: THREE.Vector3, material: MaterialName, night: boolean, out: THREE.Color): THREE.Color {
  if (!inHouse(p.x, p.y, p.z)) return out.setRGB(1, 1, 1);
  const flat = Math.abs(n.y) > 0.7;
  const big = p.x > BIG_ROOM.x0 - 0.1 && p.x < BIG_ROOM.x1 + 0.1 && p.z > BIG_ROOM.z0 - 0.1;
  const top = big ? LOW : VILLA_WALL_HEIGHT;
  const tray = big && p.x > TRAY.x0 - 0.05 && p.x < TRAY.x1 + 0.05 && p.z > TRAY.z0 - 0.05 && p.z < TRAY.z1 + 0.05;
  // Corners and the meetings of wall, floor and ceiling.
  let shade = 1 - (flat ? 0.34 : 0.26) * smooth(toWall(p.x, p.z, n.x, n.z) - 0.15, flat ? 0.5 : 0.4);
  const furniture = material === 'velvet' || material === 'curtain' || material === 'linen' || material === 'cabinet' || material === 'chair';
  if (!flat && !furniture) shade *= (1 - 0.22 * smooth(p.y, 0.4)) * (1 - 0.2 * smooth(top - p.y, 0.35));
  // Contact shadows under and round the furniture.
  if (!furniture && flat && n.y > 0 && p.y < 0.3) {
    for (const s of THINGS_ON_FLOOR) {
      const d = Math.hypot(Math.max(0, Math.abs(p.x - s.x) - s.w / 2), Math.max(0, Math.abs(p.z - s.z) - s.d / 2));
      if (d < 0.8) shade *= 1 - 0.48 * smooth(d, 0.2);
    }
  }
  // Shape for the furniture and the folds, which the even night light would flatten.
  if (material === 'curtain') shade *= 0.35 + 0.75 * Math.max(Math.abs(n.x), Math.abs(n.z)) ** 6;
  else if (furniture) shade *= 0.72 + 0.4 * Math.max(0, n.y) - 0.2 * Math.max(0, -n.y) + 0.1 * n.z + (p.y < 0.2 ? -0.2 : 0);
  let warm = 0;
  let level: number;
  // The kitchen's spotlights burn by day too, washing its tiles.
  const kitchen = big && p.z < -12;
  if (night) {
    level = 0.95;
    for (const [x, y, z] of CEILING_LAMPS) {
      const r = Math.hypot(p.x - x, p.z - z);
      if (r > 2.2) continue;
      if (n.y < -0.7) level += 0.45 * Math.exp(-((r / 0.33) ** 2)) * (Math.abs(p.y - y) < 0.1 ? 1 : 0);
      // The scallop a spotlight throws down the wall beside it.
      else if (!flat) level += 0.6 * Math.exp(-((r / (0.35 + 0.4 * Math.max(0, y - p.y))) ** 2)) * smooth(y - p.y, 1.3) * (p.y < y ? 1 : 0);
      else if (p.y < 0.3) level += 0.11 * Math.exp(-((r / 0.9) ** 2));
    }
    // The tray's glow, fading from its edge.
    if (tray && n.y < -0.7 && p.y > LOW + 0.05) warm = 1.5 * smooth(Math.min(p.x - TRAY.x0, TRAY.x1 - p.x, p.z - TRAY.z0, TRAY.z1 - p.z), 0.4);
    else if (big && n.y < -0.7) warm = 0.22 * smooth(Math.max(TRAY.x0 - p.x, p.x - TRAY.x1, TRAY.z0 - p.z, p.z - TRAY.z1), 0.35);
  } else {
    level = 0.58;
    if (kitchen && !flat) for (const [x, y, z] of CEILING_LAMPS) {
      const r = Math.hypot(p.x - x, p.z - z);
      if (r < 2.2 && p.y < y) level += 0.45 * Math.exp(-((r / (0.35 + 0.4 * (y - p.y))) ** 2)) * smooth(y - p.y, 1.3);
    }
    for (const [x, z] of DAYLIGHT) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < 7) level += 0.42 * Math.exp(-((d / 2.8) ** 2));
    }
    level = Math.min(level, 1) * (n.y < -0.7 ? 0.9 : 1);
  }
  const v = shade * level;
  out.setRGB(v, v * 0.95, v * (night ? 0.86 : 0.87));
  if (warm) out.setRGB(out.r + warm * shade, out.g + warm * shade * 0.7, out.b + warm * shade * 0.08);
  return out;
}

// Splits every triangle of a mesh in the house until it is fine enough; the floor's hidden underside is left alone.
function refine(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const names = ['position', 'normal', 'uv'] as const;
  const from = names.map((name) => source.getAttribute(name));
  const to: number[][] = names.map(() => []);
  type Corner = number[][];
  const corner = (i: number): Corner => from.map((a) => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k)));
  const length = (a: Corner, b: Corner) => Math.hypot(...a[0]!.map((v, k) => v - b[0]![k]!));
  const push = (a: Corner, b: Corner, c: Corner, depth: number) => {
    const sides = [length(a, b), length(b, c), length(c, a)];
    const longest = Math.max(...sides);
    const [x, y, z] = [0, 1, 2].map((k) => (a[0]![k]! + b[0]![k]! + c[0]![k]!) / 3);
    const hidden = a[1]![1]! < -0.9 && y! < 0.2;
    if (longest <= EDGE || depth > 24 || hidden || !(x! > H.x0 - 8 && x! < H.x1 + 8 && z! > H.z0 - 8 && z! < H.z1 + 8)) {
      for (const p of [a, b, c]) p.forEach((values, i) => to[i]!.push(...values));
      return;
    }
    const at = sides.indexOf(longest);
    const [p, q, r] = at === 0 ? [a, b, c] : at === 1 ? [b, c, a] : [c, a, b];
    const mid = p.map((values, i) => values.map((v, k) => (v + q[i]![k]!) / 2));
    push(p, mid, r, depth + 1);
    push(mid, q, r, depth + 1);
  };
  for (let i = 0; i + 2 < from[0]!.count; i += 3) push(corner(i), corner(i + 1), corner(i + 2), 0);
  const geometry = new THREE.BufferGeometry();
  names.forEach((name, i) => geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(to[i]!), from[i]!.itemSize)));
  return geometry;
}

// Bakes the meshes of the baked materials and returns the switch between day and night.
export function bakeRooms(meshes: readonly THREE.Object3D[]): (night: boolean) => void {
  const baked: { geometry: THREE.BufferGeometry; day: Float32Array; night: Float32Array }[] = [];
  const [p, n, colour] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
  for (const name of BAKED) {
    const mesh = meshes.find((object): object is THREE.Mesh => object.name === `villa-${name}`);
    if (!mesh) continue;
    const geometry = refine(mesh.geometry);
    mesh.geometry.dispose();
    mesh.geometry = geometry;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const sets = [false, true].map((night) => {
      const out = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i++) lightAt(p.fromBufferAttribute(position, i), n.fromBufferAttribute(normal, i), name, night, colour).toArray(out, i * 3);
      return out;
    });
    geometry.setAttribute('color', new THREE.BufferAttribute(sets[0]!.slice(), 3));
    baked.push({ geometry, day: sets[0]!, night: sets[1]! });
  }
  return (night) => {
    for (const set of baked) {
      const attribute = set.geometry.getAttribute('color') as THREE.BufferAttribute;
      attribute.array.set(night ? set.night : set.day);
      attribute.needsUpdate = true;
    }
  };
}
