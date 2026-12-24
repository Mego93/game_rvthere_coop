import { VILLA_BUILDING_WALLS, VILLA_FLOOR, VILLA_HOUSE_RECT, VILLA_SOLIDS, VILLA_WALL_HEIGHT } from '@lodgy/shared';
import * as THREE from 'three';
import { BIG_ROOM, CEILING_LAMPS, TRAY } from './villaHouse';
import type { MaterialName } from './villaMaterials';

// The light and shade of the rooms, baked into vertex colours once: one set for the day and one for the night.
export const BAKED: readonly MaterialName[] = ['floorLiving', 'floorWing', 'renderInside', 'ceiling', 'velvet', 'curtain', 'linen', 'cabinet', 'chair'];
// Triangles are split until no edge is longer than this, so that there are vertices to carry the light: wider apart on phones,
// and on the furniture, whose light follows its shape.
const EDGE = { full: 0.78, lite: 1.18 };
const FURNITURE_EDGE = 1.6;
const H = VILLA_HOUSE_RECT;
const LOW = VILLA_WALL_HEIGHT - BIG_ROOM.drop;
// Where daylight comes in: the doors and the windows that rooms have behind their glass.
const DAYLIGHT: readonly (readonly [number, number])[] = [
  [-27.5, -2], [-7.5, -2], [2.5, -2], [10, -7.5], [-32, -2], [-21.5, -2], [-16.5, -2], [-12, -2], [10, -18], [10, -13], [-12.85, -7.3], [-12.85, -3.9],
];
const THINGS_ON_FLOOR = VILLA_SOLIDS.filter((s) => s.h > 0.3 && s.floor === VILLA_FLOOR.house && s.x > H.x0 && s.x < H.x1 && s.z > H.z0 && s.z < H.z1);

const smooth = (d: number, reach: number) => Math.exp(-Math.max(0, d) / reach);
// Math.hypot is several times slower, and this is asked millions of times.
const across = (dx: number, dz: number) => Math.sqrt(dx * dx + dz * dz);
const inHouse = (x: number, y: number, z: number) => x > H.x0 - 0.2 && x < H.x1 + 0.2 && z > H.z0 - 0.2 && z < H.z1 + 0.05 && y < VILLA_WALL_HEIGHT + 0.01;

// What can matter to a point is looked up by the 2 m square it stands in, not searched for among everything.
function near<T>(items: readonly T[], reach: (item: T) => readonly [number, number, number, number], margin: number): (x: number, z: number) => readonly T[] {
  const cells = new Map<number, T[]>();
  return (x, z) => {
    const [i, k] = [Math.floor(x / 2), Math.floor(z / 2)];
    const key = i * 1000 + k;
    let found = cells.get(key);
    if (!found) {
      found = items.filter((item) => {
        const [x0, x1, z0, z1] = reach(item);
        return x1 > i * 2 - margin && x0 < i * 2 + 2 + margin && z1 > k * 2 - margin && z0 < k * 2 + 2 + margin;
      });
      cells.set(key, found);
    }
    return found;
  };
}
const wallsNear = near(VILLA_BUILDING_WALLS, ({ center: c, halfExtents: e }) => [c.x - e.x, c.x + e.x, c.z - e.z, c.z + e.z], 2);
const thingsNear = near(THINGS_ON_FLOOR, (s) => [s.x - s.w / 2, s.x + s.w / 2, s.z - s.d / 2, s.z + s.d / 2], 0.8);
const lampsNear = near(CEILING_LAMPS, ([x, , z]) => [x, x, z, z], 2.2);

// How far (x, z) is from the walls a surface could meet: all of them for a floor or ceiling, only those crossing it for a wall.
function toWall(x: number, z: number, nx: number, nz: number): number {
  let near = 9;
  for (const { center: c, halfExtents: e } of wallsNear(x, z)) {
    const alongX = e.x > e.z;
    if (Math.abs(nx) > 0.7 && !alongX) continue;
    if (Math.abs(nz) > 0.7 && alongX) continue;
    near = Math.min(near, across(Math.max(0, Math.abs(x - c.x) - e.x), Math.max(0, Math.abs(z - c.z) - e.z)));
  }
  return near;
}

// Under a grey sky the lamps that are lit make warm islands: the sofa, the coffee table, the breakfast table, the worktop.
const WARM_SPOTS: readonly (readonly [number, number, number])[] = [[-9.6, -6.6, 1.5], [-6.8, -6.8, 1.3], [-8.5, -11.4, 1.7], [-9.2, -16.6, 1.9]];

export function lightAt(p: THREE.Vector3, n: THREE.Vector3, material: MaterialName, night: boolean, out: THREE.Color, rain = false): THREE.Color {
  if (!inHouse(p.x, p.y, p.z)) return out.setRGB(1, 1, 1);
  const flat = Math.abs(n.y) > 0.7;
  const big = p.x > BIG_ROOM.x0 - 0.1 && p.x < BIG_ROOM.x1 + 0.1 && p.z > BIG_ROOM.z0 - 0.1;
  const top = big ? LOW : VILLA_WALL_HEIGHT;
  const tray = big && p.x > TRAY.x0 - 0.05 && p.x < TRAY.x1 + 0.05 && p.z > TRAY.z0 - 0.05 && p.z < TRAY.z1 + 0.05;
  // The furniture is shaded by its shape alone, which also spares the looking round for every one of its many corners.
  const furniture = material === 'velvet' || material === 'curtain' || material === 'linen' || material === 'cabinet' || material === 'chair';
  const loose = material === 'velvet' || material === 'curtain' || material === 'cabinet' || material === 'chair';
  // Corners and the meetings of wall, floor and ceiling.
  let shade = loose ? 1 : 1 - (flat ? 0.34 : 0.26) * smooth(toWall(p.x, p.z, n.x, n.z) - 0.15, flat ? 0.5 : 0.4);
  if (!flat && !furniture) shade *= (1 - 0.22 * smooth(p.y, 0.4)) * (1 - 0.2 * smooth(top - p.y, 0.35));
  // Contact shadows under and round the furniture.
  if (!furniture && flat && n.y > 0 && p.y < 0.3) {
    for (const s of thingsNear(p.x, p.z)) {
      const d = across(Math.max(0, Math.abs(p.x - s.x) - s.w / 2), Math.max(0, Math.abs(p.z - s.z) - s.d / 2));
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
    if (!loose) for (const [x, y, z] of lampsNear(p.x, p.z)) {
      const r = across(p.x - x, p.z - z);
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
    if (kitchen && !flat) for (const [x, y, z] of lampsNear(p.x, p.z)) {
      const r = across(p.x - x, p.z - z);
      if (r < 2.2 && p.y < y) level += 0.45 * Math.exp(-((r / (0.35 + 0.4 * (y - p.y))) ** 2)) * smooth(y - p.y, 1.3);
    }
    for (const [x, z] of DAYLIGHT) {
      const d = across(p.x - x, p.z - z);
      if (d < 7) level += 0.42 * Math.exp(-((d / 2.8) ** 2));
    }
    level = Math.min(level, 1) * (n.y < -0.7 ? 0.9 : 1);
  }
  const v = shade * level;
  out.setRGB(v, v * 0.95, v * (night ? 0.86 : 0.87));
  if (warm) out.setRGB(out.r + warm * shade, out.g + warm * shade * 0.7, out.b + warm * shade * 0.08);
  if (rain && !night) {
    // The daylight comes in weak and blue.
    out.setRGB(out.r * 0.66, out.g * 0.76, out.b * 0.94);
    let lit = 0;
    for (const [x, z, reach] of WARM_SPOTS) lit = Math.max(lit, Math.exp(-((across(p.x - x, p.z - z) / reach) ** 2)));
    out.setRGB(out.r + lit * shade * 0.95, out.g + lit * shade * 0.5, out.b + lit * shade * 0.1);
  }
  return out;
}

// Splits every triangle of a mesh in the house until it is fine enough, sharing the new corners; the floor's hidden underside is left alone.
// A mesh already fine enough is returned as it was.
function refine(source: THREE.BufferGeometry, edge: number): THREE.BufferGeometry {
  const names = ['position', 'normal', 'uv'] as const;
  const from = names.map((name) => source.getAttribute(name).array);
  const count = source.getAttribute('position').count;
  // Eight numbers a corner: where it is, which way it faces and its place on the picture.
  let data = new Float32Array(count * 8 * 2);
  for (let i = 0; i < count; i++) {
    data.set([from[0]![i * 3]!, from[0]![i * 3 + 1]!, from[0]![i * 3 + 2]!, from[1]![i * 3]!, from[1]![i * 3 + 1]!, from[1]![i * 3 + 2]!, from[2]![i * 2]!, from[2]![i * 2 + 1]!], i * 8);
  }
  let used = count;
  const index: number[] = [];
  const middles = new Map<number, number>();
  const middle = (a: number, b: number) => {
    const key = a < b ? a * 0x400000 + b : b * 0x400000 + a;
    let at = middles.get(key);
    if (at === undefined) {
      if ((used + 1) * 8 > data.length) {
        const more = new Float32Array(data.length * 2);
        more.set(data);
        data = more;
      }
      at = used++;
      for (let k = 0; k < 8; k++) data[at * 8 + k] = (data[a * 8 + k]! + data[b * 8 + k]!) / 2;
      middles.set(key, at);
    }
    return at;
  };
  const length = (a: number, b: number) => (data[a * 8]! - data[b * 8]!) ** 2 + (data[a * 8 + 1]! - data[b * 8 + 1]!) ** 2 + (data[a * 8 + 2]! - data[b * 8 + 2]!) ** 2;
  const push = (a: number, b: number, c: number, depth: number): void => {
    const [ab, bc, ca] = [length(a, b), length(b, c), length(c, a)];
    const longest = Math.max(ab, bc, ca);
    if (longest > edge * edge && depth < 24) {
      const x = (data[a * 8]! + data[b * 8]! + data[c * 8]!) / 3;
      const y = (data[a * 8 + 1]! + data[b * 8 + 1]! + data[c * 8 + 1]!) / 3;
      const z = (data[a * 8 + 2]! + data[b * 8 + 2]! + data[c * 8 + 2]!) / 3;
      if (x > H.x0 - 1 && x < H.x1 + 1 && z > H.z0 - 1 && z < H.z1 + 1 && !(data[a * 8 + 4]! < -0.9 && y < 0.2)) {
        const [p, q, r] = longest === ab ? [a, b, c] : longest === bc ? [b, c, a] : [c, a, b];
        const m = middle(p, q);
        push(p, m, r, depth + 1);
        push(m, q, r, depth + 1);
        return;
      }
    }
    index.push(a, b, c);
  };
  for (let i = 0; i + 2 < count; i += 3) push(i, i + 1, i + 2, 0);
  if (used === count) return source;
  const geometry = new THREE.BufferGeometry();
  for (const [name, offset, size] of [['position', 0, 3], ['normal', 3, 3], ['uv', 6, 2]] as const) {
    const values = new Float32Array(used * size);
    for (let i = 0; i < used; i++) for (let k = 0; k < size; k++) values[i * size + k] = data[i * 8 + offset + k]!;
    geometry.setAttribute(name, new THREE.BufferAttribute(values, size));
  }
  geometry.setIndex(index);
  return geometry;
}

// Splits the meshes of the baked materials and returns the switch between day and night. Each setting is worked out the first time it is asked for.
export function bakeRooms(meshes: readonly THREE.Object3D[], lite = false): (night: boolean, rain?: boolean) => void {
  const baked: { name: MaterialName; geometry: THREE.BufferGeometry; sets: (Float32Array | undefined)[] }[] = [];
  for (const name of BAKED) {
    const mesh = meshes.find((object): object is THREE.Mesh => object.name === `villa-${name}`);
    if (!mesh) continue;
    const furniture = name === 'velvet' || name === 'curtain' || name === 'linen' || name === 'cabinet' || name === 'chair';
    const geometry = refine(mesh.geometry, furniture ? FURNITURE_EDGE : EDGE[lite ? 'lite' : 'full']);
    if (geometry !== mesh.geometry) {
      mesh.geometry.dispose();
      mesh.geometry = geometry;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(1), 3));
    baked.push({ name, geometry, sets: [] });
  }
  const [p, n, colour] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
  return (night, rain = false) => {
    const which = night ? 1 : rain ? 2 : 0;
    for (const { name, geometry, sets } of baked) {
      let set = sets[which];
      if (!set) {
        const position = geometry.getAttribute('position');
        const normal = geometry.getAttribute('normal');
        set = sets[which] = new Float32Array(position.count * 3);
        for (let i = 0; i < position.count; i++) lightAt(p.fromBufferAttribute(position, i), n.fromBufferAttribute(normal, i), name, night, colour, rain).toArray(set, i * 3);
      }
      const attribute = geometry.getAttribute('color') as THREE.BufferAttribute;
      attribute.array.set(set);
      attribute.needsUpdate = true;
    }
  };
}
