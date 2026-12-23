import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const KEPT = ['position', 'normal', 'uv', 'uv1', 'color'];
// Instances are written out only where the copies stay small: a heavy model is cheaper drawn many times.
const INSTANCE_VERTICES = 250_000;


// Attributes as plain floats: model files pack them in integers, which a world matrix cannot be applied to.
function plain(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): THREE.BufferAttribute {
  const out = new Float32Array(attribute.count * attribute.itemSize);
  for (let i = 0; i < attribute.count; i++) {
    for (let k = 0; k < attribute.itemSize; k++) out[i * attribute.itemSize + k] = attribute.getComponent(i, k);
  }
  return new THREE.BufferAttribute(out, attribute.itemSize);
}

function baked(mesh: THREE.Mesh, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  for (const name of KEPT) {
    const attribute = mesh.geometry.getAttribute(name);
    if (attribute) geometry.setAttribute(name, plain(attribute as THREE.BufferAttribute));
  }
  const count = geometry.getAttribute('position').count;
  const index = Array.from(mesh.geometry.index?.array ?? Array.from({ length: count }, (_, i) => i));
  // A mirrored placement turns its triangles inside out.
  if (matrix.determinant() < 0) for (let i = 0; i + 2 < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
  geometry.setIndex(index);
  return geometry.applyMatrix4(matrix);
}

// A picture-less opaque material, whose colour a vertex colour says as well.
function flatOf(material: THREE.Material): THREE.MeshStandardMaterial | null {
  const m = material as THREE.MeshStandardMaterial;
  if (!m.isMeshStandardMaterial || m.transparent || m.alphaTest > 0) return null;
  return m.map || m.normalMap || m.roughnessMap || m.metalnessMap || m.emissiveMap || m.alphaMap || m.aoMap ? null : m;
}

function painted(geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial): void {
  const own = material.vertexColors ? geometry.getAttribute('color') : undefined;
  const count = geometry.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  const { r, g, b } = material.color;
  for (let i = 0; i < count; i++) colours.set([r * (own?.getX(i) ?? 1), g * (own?.getY(i) ?? 1), b * (own?.getZ(i) ?? 1)], i * 3);
  geometry.deleteAttribute('uv');
  geometry.deleteAttribute('uv1');
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}

// The colour of one copy, put into its vertices.
function tinted(geometry: THREE.BufferGeometry, mesh: THREE.Mesh, index: number): void {
  const instanced = mesh as THREE.InstancedMesh;
  if (!instanced.isInstancedMesh || !instanced.instanceColor) return;
  const tint = new THREE.Color();
  instanced.getColorAt(index, tint);
  const colours = geometry.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i < colours.count; i++) colours.setXYZ(i, colours.getX(i) * tint.r, colours.getY(i) * tint.g, colours.getZ(i) * tint.b);
}

const matricesOf = (mesh: THREE.Mesh): THREE.Matrix4[] => {
  const instanced = mesh as THREE.InstancedMesh;
  if (!instanced.isInstancedMesh) return [mesh.matrixWorld];
  return Array.from({ length: instanced.count }, (_, i) => {
    const own = new THREE.Matrix4();
    instanced.getMatrixAt(i, own);
    return own.premultiply(mesh.matrixWorld);
  });
};

const planes = new Map<string, number>();

// What a material looks like: model files and clipped copies repeat one look under many materials.
// `painted`: the colour and the finish are left out, for parts whose colour goes into their vertices.
function lookOf(material: THREE.Material, painted = false): string {
  const m = material as THREE.MeshStandardMaterial;
  if (!m.isMeshStandardMaterial) return m.uuid;
  const clip = (m.clippingPlanes ?? []).map((p) => `${p.normal.toArray()}/${p.constant}`).join();
  if (!planes.has(clip)) planes.set(clip, planes.size);
  const maps = [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.emissiveMap, m.alphaMap, m.aoMap].map((t) => (t ? `${t.source.uuid}:${t.repeat.toArray()}:${t.offset.toArray()}:${t.flipY}` : ''));
  const finish = painted ? '' : [m.color.getHex(), m.roughness, m.metalness, m.vertexColors].join();
  return [m.type, maps, finish, m.emissive.getHex(), m.emissiveIntensity, m.side, m.transparent, m.opacity, m.alphaTest, m.depthWrite, planes.get(clip)].join('|');
}

// The average colour of a picture; null where there is no canvas or no picture.
function averageOf(texture: THREE.Texture): THREE.Color | null {
  const image = texture.image as CanvasImageSource | undefined;
  const context = typeof document === 'undefined' || !image ? null : document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.canvas.width = context.canvas.height = 1;
  context.drawImage(image!, 0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return new THREE.Color().setRGB(r! / 255, g! / 255, b! / 255, THREE.SRGBColorSpace);
}

// Trades each picture under the roots for its average colour, for models seen from too far to tell and drawn part by part otherwise.
export function flattenPictures(roots: readonly THREE.Object3D[]): void {
  for (const root of roots) {
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      const material = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (!mesh.isMesh || !material?.map) return;
      const colour = averageOf(material.map);
      if (!colour) return;
      material.color.multiply(colour);
      material.map = null;
    });
  }
}

// Draws the pictures (null for the white patch of the plain parts) on one square sheet, cell by cell from the top left; null where there is no canvas.
export type PaintSheet = (images: readonly (CanvasImageSource | null)[], columns: number, cell: number) => THREE.Texture | null;

const paintSheet: PaintSheet = (images, columns, cell) => {
  const context = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!context) return null;
  context.canvas.width = context.canvas.height = columns * cell;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, columns * cell, columns * cell);
  images.forEach((image, i) => image && context.drawImage(image, (i % columns) * cell, Math.floor(i / columns) * cell, cell, cell));
  const texture = new THREE.CanvasTexture(context.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 4;
  return texture;
};

// A UV may stray this far over the edge of its tile and still be taken as inside it.
const UV_SLACK = 0.02;

// The geometry's UVs as they fall on one tile of the picture, within 0 to 1; null when the picture repeats across it.
function tileUv(geometry: THREE.BufferGeometry, map: THREE.Texture | null): Float32Array | null {
  const uv = geometry.getAttribute('uv');
  const count = geometry.getAttribute('position').count;
  const out = new Float32Array(count * 2);
  if (!map) return out.fill(0.5);
  if (!uv) return null;
  map.updateMatrix();
  const point = new THREE.Vector2();
  const low = [Infinity, Infinity];
  const high = [-Infinity, -Infinity];
  for (let i = 0; i < count; i++) {
    point.set(uv.getX(i), uv.getY(i)).applyMatrix3(map.matrix);
    if (map.flipY) point.y = 1 - point.y;
    point.toArray(out, i * 2);
    for (let k = 0; k < 2; k++) {
      low[k] = Math.min(low[k]!, out[i * 2 + k]!);
      high[k] = Math.max(high[k]!, out[i * 2 + k]!);
    }
  }
  const tile = low.map((v) => Math.floor(v + UV_SLACK));
  if (high.some((v, k) => v > tile[k]! + 1 + UV_SLACK)) return null;
  for (let i = 0; i < out.length; i++) out[i] = THREE.MathUtils.clamp(out[i]! - tile[i % 2]!, 0, 1);
  return out;
}

// Puts the colour pictures of the meshes under the roots on one sheet, the plain colours in the vertices, so that mergeStatic can draw different models together. A picture that repeats, or a see-through or glowing-picture material, is left as it is; normal and roughness maps are dropped, being too fine to see on clutter.
export function atlasPictures(roots: readonly THREE.Object3D[], cell: number, paint: PaintSheet = paintSheet): void {
  const found: { mesh: THREE.Mesh; material: THREE.MeshStandardMaterial; uv: Float32Array }[] = [];
  const sources = new Map<THREE.Texture['source'], CanvasImageSource>();
  for (const root of roots) {
    root.traverse((object) => {
      const mesh = object as THREE.Mesh & { isSkinnedMesh?: boolean };
      const material = mesh.material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[] | undefined;
      if (!mesh.isMesh || mesh.isSkinnedMesh || !material || Array.isArray(material) || !material.isMeshStandardMaterial) return;
      if (material.transparent || material.emissiveMap || material.alphaMap || (material.map && !material.map.image)) return;
      const uv = tileUv(mesh.geometry, material.map);
      if (!uv) return;
      if (material.map) sources.set(material.map.source, material.map.image as CanvasImageSource);
      found.push({ mesh, material, uv });
    });
  }
  if (sources.size < 2) return;
  const cells = [null, ...sources.keys()];
  const columns = Math.ceil(Math.sqrt(cells.length));
  const sheet = paint(cells.map((source) => (source ? sources.get(source)! : null)), columns, cell);
  if (!sheet) return;
  // Half a texel in from each cell's edge, so that a neighbour does not bleed in.
  const inset = 0.5 / cell;
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const geometries = new Map<string, THREE.BufferGeometry>();
  for (const { mesh, material, uv } of found) {
    const look = lookOf(Object.assign(material.clone(), { map: null, normalMap: null, roughnessMap: null, metalnessMap: null, aoMap: null, color: new THREE.Color(), roughness: 0.8, metalness: 0.05, vertexColors: true }));
    let shared = materials.get(look);
    if (!shared) {
      shared = new THREE.MeshStandardMaterial({ map: sheet, vertexColors: true, roughness: 0.8, metalness: 0.05, side: material.side, alphaTest: material.alphaTest, emissive: material.emissive.clone(), emissiveIntensity: material.emissiveIntensity, clippingPlanes: material.clippingPlanes, clipShadows: material.clipShadows });
      materials.set(look, shared);
    }
    const key = `${mesh.geometry.uuid} ${material.uuid}`;
    let geometry = geometries.get(key);
    if (!geometry) {
      geometry = baked(mesh, new THREE.Matrix4());
      geometry.deleteAttribute('uv1');
      const index = material.map ? cells.indexOf(material.map.source) : 0;
      const placed = uv.map((v, i) => ((i % 2 === 0 ? index % columns : Math.floor(index / columns)) + THREE.MathUtils.clamp(v, inset, 1 - inset)) / columns);
      const own = material.vertexColors ? geometry.getAttribute('color') : undefined;
      const colours = new Float32Array(uv.length / 2 * 3);
      const { r, g, b } = material.color;
      for (let i = 0; i < uv.length / 2; i++) colours.set([r * (own?.getX(i) ?? 1), g * (own?.getY(i) ?? 1), b * (own?.getZ(i) ?? 1)], i * 3);
      geometry.setAttribute('uv', new THREE.BufferAttribute(placed, 2));
      geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      geometries.set(key, geometry);
    }
    mesh.geometry = geometry;
    mesh.material = shared;
  }
}

// Draws the still meshes under the roots that share a material as one mesh each, added to the target; the originals are taken out. With `cell`, only meshes within the same square of that many metres are put together, so that far ones can still be left out.
export function mergeStatic(target: THREE.Object3D, roots: readonly THREE.Object3D[], cell = 0): THREE.Mesh[] {
  const groups = new Map<string, THREE.Mesh[]>();
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverseVisible((object) => {
      const mesh = object as THREE.Mesh & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean };
      if (!mesh.isMesh || mesh.isSkinnedMesh || Array.isArray(mesh.material)) return;
      let square = '';
      if (mesh.isInstancedMesh) {
        const instanced = mesh as unknown as THREE.InstancedMesh;
        // Copies of their own colours can be written out only where the colour has a vertex colour to go into.
        const tintable = flatOf(mesh.material) !== null || ((mesh.material as THREE.MeshStandardMaterial).vertexColors && mesh.geometry.getAttribute('color') !== undefined);
        if ((instanced.instanceColor && !tintable) || instanced.count * mesh.geometry.getAttribute('position').count > INSTANCE_VERTICES) return;
      }
      if (cell > 0) {
        const centre = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
        square = `${Math.floor(centre.x / cell)},${Math.floor(centre.z / cell)}`;
      }
      const flat = flatOf(mesh.material);
      const shape = flat ? '' : KEPT.filter((name) => mesh.geometry.getAttribute(name)).join();
      const key = `${flat ? `flat ${lookOf(flat, true)}` : lookOf(mesh.material)} ${shape} ${mesh.castShadow} ${mesh.receiveShadow} ${mesh.renderOrder} ${square}`;
      const found = groups.get(key);
      if (found) found.push(mesh);
      else groups.set(key, [mesh]);
    });
  }
  const flats = new Map<string, THREE.MeshStandardMaterial>();
  const merged: THREE.Mesh[] = [];
  for (const meshes of groups.values()) {
    if (meshes.reduce((sum, m) => sum + matricesOf(m).length, 0) < 2) continue;
    const first = meshes[0]!;
    const flat = flatOf(first.material as THREE.Material);
    const parts = meshes.flatMap((mesh) =>
      matricesOf(mesh).map((matrix, i) => {
        const part = baked(mesh, matrix);
        if (flat) painted(part, mesh.material as THREE.MeshStandardMaterial);
        tinted(part, mesh, i);
        return part;
      }),
    );
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    if (!geometry) continue;
    let material = first.material as THREE.Material;
    if (flat) {
      const look = lookOf(flat, true);
      let shared = flats.get(look);
      if (!shared) {
        shared = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05, side: flat.side, emissive: flat.emissive.clone(), emissiveIntensity: flat.emissiveIntensity, clippingPlanes: flat.clippingPlanes, clipShadows: flat.clipShadows });
        flats.set(look, shared);
      }
      material = shared;
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'outdoor-merged';
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.renderOrder = first.renderOrder;
    for (const old of meshes) old.removeFromParent();
    target.add(mesh);
    merged.push(mesh);
  }
  return merged;
}
