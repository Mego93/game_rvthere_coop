import * as THREE from 'three';

// An unfinished house as they stand along the road: a concrete frame filled with breeze blocks or red brick, window holes without windows, the top storey half built and its iron left standing. Drawn in code, with its own block texture.

function blocks(mortar: readonly number[], face: readonly number[]): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const row = Math.floor(y / 16);
      const at = (x + (row % 2) * 16) % size;
      const joint = y % 16 < 2 || at % 32 < 2;
      const grain = 0.86 + 0.28 * (((x * 73856093) ^ (y * 19349663) ^ ((row * 32 + Math.floor(at / 32)) * 83492791)) >>> 0) % 97 / 97;
      const colour = joint ? mortar : face;
      data.set([...colour.map((c) => Math.min(255, Math.round(c * grain))), 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export interface Shell {
  x: number;
  y: number;
  z: number;
  // Turns the front (+z) to the road.
  yaw: number;
  width: number;
  storeys: number;
  brick: boolean;
}

const STOREY = 3;
const DEPTH = 7;

export function createUnfinished(shells: readonly Shell[]): { group: THREE.Group; dispose(): void } {
  const group = new THREE.Group();
  const kinds = [blocks([120, 116, 108], [168, 163, 152]), blocks([176, 156, 138], [176, 84, 58]), null];
  const lists = kinds.map(() => ({ positions: [] as number[], uvs: [] as number[] }));
  for (const shell of shells) {
    const cos = Math.cos(shell.yaw);
    const sin = Math.sin(shell.yaw);
    // A box between two corners in the shell's own frame, into one of the three materials.
    const box = (kind: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
      const list = lists[kind]!;
      const geometry = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed();
      const p = geometry.getAttribute('position');
      const n = geometry.getAttribute('normal');
      for (let v = 0; v < p.count; v++) {
        const x = p.getX(v) + (x0 + x1) / 2;
        const y = p.getY(v) + (y0 + y1) / 2;
        const z = p.getZ(v) + (z0 + z1) / 2;
        list.positions.push(shell.x + x * cos + z * sin, shell.y + y, shell.z - x * sin + z * cos);
        // Blocks 40 by 20 cm, laid level on every face.
        list.uvs.push((Math.abs(n.getX(v)) > 0.5 ? z : x) / 1.6, (Math.abs(n.getY(v)) > 0.5 ? z : y) / 1.6);
      }
      geometry.dispose();
    };
    const half = shell.width / 2;
    const fill = shell.brick ? 1 : 0;
    // A wall along x or z at `at`, with window holes, from `from` to `to`.
    const wall = (along: 'x' | 'z', at: number, from: number, to: number, base: number, holes: number, door: boolean) => {
      const piece = (a: number, b: number, y0: number, y1: number) => (along === 'x' ? box(fill, a, y0, at - 0.1, b, y1, at + 0.1) : box(fill, at - 0.1, y0, a, at + 0.1, y1, b));
      const bay = (to - from) / Math.max(1, holes);
      for (let k = 0; k < Math.max(1, holes); k++) {
        const a = from + k * bay;
        if (holes === 0) piece(a, a + bay, base, base + STOREY - 0.25);
        else {
          const l = a + bay * 0.28;
          const r = a + bay * 0.72;
          const sill = door && k === 0 ? 0 : 1;
          piece(a, l, base, base + STOREY - 0.25);
          piece(r, a + bay, base, base + STOREY - 0.25);
          if (sill) piece(l, r, base, base + sill);
          piece(l, r, base + 2.25, base + STOREY - 0.25);
        }
      }
    };
    for (let s = 0; s < shell.storeys; s++) {
      const base = s * STOREY;
      const top = s === shell.storeys - 1;
      wall('x', DEPTH / 2, -half, half, base, Math.round(shell.width / 2.8), s === 0);
      if (!top) wall('x', -DEPTH / 2, -half, half, base, 0, false);
      wall('z', -half, -DEPTH / 2, DEPTH / 2, base, 2, false);
      if (!top) wall('z', half, -DEPTH / 2, DEPTH / 2, base, 1, false);
      // The slab, proud of the walls, and the frame's posts.
      box(2, -half - 0.25, base + STOREY - 0.25, -DEPTH / 2 - 0.25, half + 0.25, base + STOREY, DEPTH / 2 + 0.25);
    }
    // Under the ground, so that nothing floats on a slope.
    box(2, -half, -1.5, -DEPTH / 2, half, 0.05, DEPTH / 2);
    const roof = shell.storeys * STOREY;
    for (const x of [-half + 0.15, 0, half - 0.15]) {
      for (const z of [-DEPTH / 2 + 0.15, DEPTH / 2 - 0.15]) {
        for (let s = 0; s < shell.storeys; s++) box(2, x - 0.18, s * STOREY, z - 0.18, x + 0.18, (s + 1) * STOREY, z + 0.18);
        box(2, x - 0.15, roof, z - 0.15, x + 0.15, roof + 0.9, z + 0.15);
        for (const d of [-0.08, 0.08]) box(2, x + d - 0.015, roof + 0.9, z - 0.015, x + d + 0.015, roof + 1.6 + d, z + 0.015);
      }
    }
  }
  const disposables: { dispose(): void }[] = [];
  lists.forEach((list, k) => {
    if (list.positions.length === 0) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(list.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(list.uvs, 2));
    geometry.computeVertexNormals();
    const map = kinds[k];
    const material = new THREE.MeshLambertMaterial(map ? { map } : { color: 0x9c988f });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'unfinished';
    group.add(mesh);
    disposables.push(geometry, material, ...(map ? [map] : []));
  });
  return { group, dispose: () => disposables.forEach((d) => d.dispose()) };
}
