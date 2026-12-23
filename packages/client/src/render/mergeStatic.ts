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
        if (instanced.instanceColor || instanced.count * mesh.geometry.getAttribute('position').count > INSTANCE_VERTICES) return;
      }
      if (cell > 0) {
        const instanced = mesh as unknown as THREE.InstancedMesh;
        if (!instanced.boundingSphere) instanced.computeBoundingSphere();
        const centre = instanced.boundingSphere!.center;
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
      matricesOf(mesh).map((matrix) => {
        const part = baked(mesh, matrix);
        if (flat) painted(part, mesh.material as THREE.MeshStandardMaterial);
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
