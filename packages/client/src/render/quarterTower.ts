import * as THREE from 'three';

// The part of the model that is plain shaft, from the foot, as a share of its height.
export const SHAFT_CUT = 0.6;

const below = (geometry: THREE.BufferGeometry, cut: number): THREE.BufferGeometry => {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const count = index?.count ?? position.count;
  const kept: number[] = [];
  for (let i = 0; i < count; i += 3) {
    const corners = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
    if (corners.every((c) => position.getY(c) <= cut)) kept.push(...corners);
  }
  // Only the corners still used, so that the piece's bounds are its own.
  const used = [...new Set(kept)];
  const at = new Map(used.map((v, i) => [v, i]));
  const out = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const size = attribute.itemSize;
    const data = new Float32Array(used.length * size);
    used.forEach((v, i) => {
      for (let k = 0; k < size; k++) data[i * size + k] = attribute.getComponent(v, k);
    });
    out.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  out.setIndex(kept.map((v) => at.get(v)!));
  return out;
};

// The model, standing on the origin, made to fill a box `width` square and `height` tall: to scale at the top, its shaft repeated under it.
export function stackTower(model: THREE.BufferGeometry, width: number, height: number): THREE.BufferGeometry[] {
  model.computeBoundingBox();
  const box = model.boundingBox!;
  const scale = width / (box.max.x - box.min.x);
  const to = (g: THREE.BufferGeometry, y: number, stretch: number) => g.scale(scale, scale * stretch, width / (box.max.z - box.min.z)).translate(0, y, 0);
  const own = (box.max.y - box.min.y) * scale;
  if (height <= own * 1.1) return [to(model.clone(), 0, height / own)];
  const shaft = below(model, box.max.y * SHAFT_CUT);
  shaft.computeBoundingBox();
  const piece = (shaft.boundingBox!.max.y - shaft.boundingBox!.min.y) * scale;
  const count = Math.max(1, Math.round((height - own) / piece));
  const each = (height - own) / count;
  return [...Array.from({ length: count }, (_, i) => to(shaft.clone(), i * each, each / piece)), to(model.clone(), height - own, 1)];
}
