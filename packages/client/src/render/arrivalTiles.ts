import * as THREE from 'three';

const SLACK = 0.02;

// A geometry whose picture repeats, with each triangle brought back to the picture's first tile, so that the picture can go on a sheet with others and still look the same; null where a triangle runs over more than one tile.
export function onOneTile(geometry: THREE.BufferGeometry): THREE.BufferGeometry | null {
  const uv = geometry.getAttribute('uv');
  if (!uv) return null;
  const index = geometry.index;
  const count = index?.count ?? uv.count;
  const from: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const known = new Map<string, number>();
  let moved = false;
  for (let i = 0; i + 2 < count; i += 3) {
    const corners = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
    const us = corners.map((c) => uv.getX(c));
    const vs = corners.map((c) => uv.getY(c));
    const [tu, tv] = [us, vs].map((list) => Math.floor(Math.min(...list) + SLACK)) as [number, number];
    if (Math.max(...us) > tu + 1 + SLACK || Math.max(...vs) > tv + 1 + SLACK) return null;
    moved ||= tu !== 0 || tv !== 0;
    corners.forEach((corner, k) => {
      const key = `${corner},${tu},${tv}`;
      let at = known.get(key);
      if (at === undefined) {
        known.set(key, (at = from.length));
        from.push(corner);
        uvs.push(THREE.MathUtils.clamp(us[k]! - tu, 0, 1), THREE.MathUtils.clamp(vs[k]! - tv, 0, 1));
      }
      indices.push(at);
    });
  }
  if (!moved) return geometry;
  const out = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    if (name === 'uv') continue;
    const size = attribute.itemSize;
    const values = new Float32Array(from.length * size);
    from.forEach((corner, i) => {
      for (let k = 0; k < size; k++) values[i * size + k] = attribute.getComponent(corner, k);
    });
    out.setAttribute(name, new THREE.BufferAttribute(values, size));
  }
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.setIndex(indices);
  return out;
}
