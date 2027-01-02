import * as THREE from 'three';
import { DetailMesh, EVERY, FAR, FULL, MID, PartList, Pieces, type Part } from './arrivalDetail';
import { lightName, type LightPack } from './arrivalLight';
import { onOneTile } from './arrivalTiles';
import { atlasPictures } from './mergeStatic';
import { MODEL_MANIFEST, modelFile, type ModelKey } from './modelManifest';
import { instantiate } from './models';

// What stands outside the terminal (cars, palms, bollards, luggage), each thing a piece of its own in a few merged meshes.

export interface Standing {
  key: ModelKey;
  matrix: THREE.Matrix4;
  // The body colour of a car.
  paint?: number;
  // Small clutter casts none.
  shadow?: boolean;
}

export interface OutdoorOptions {
  phone: boolean;
  light: LightPack | null;
  model?: (key: ModelKey) => THREE.Object3D | null;
}

export interface Outdoors {
  meshes: DetailMesh[];
  pieces: Pieces<'outside'>;
  parts: Part[];
}

// The side of a picture on the sheet the models share.
const SHEET_CELL = 256;
const ONE = new THREE.Vector2(1, 1);
const ZERO = new THREE.Vector2();
const WHITE = new THREE.Color(1, 1, 1);

interface TemplatePart {
  mesh: THREE.Mesh;
  levels: number;
  // The model's own colour of what a copy may paint.
  body: THREE.Color | null;
}

interface Bucket {
  material: THREE.MeshStandardMaterial;
  shadow: boolean;
  positions: number[];
  normals: number[];
  uvs: number[];
  colours: number[];
  indices: number[];
  parts: PartList;
}

// Every mesh of the model in its three levels, each at its place under the model's root.
function templateOf(key: ModelKey, options: OutdoorOptions): TemplatePart[] {
  const root = (options.model ?? instantiate)(key);
  if (!root) return [];
  root.updateMatrixWorld(true);
  const file = root.children[0] ?? root;
  const light = options.light?.(lightName(modelFile(MODEL_MANIFEST[key], options.phone))) ?? null;
  const parts: TemplatePart[] = [];
  const add = (geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial, matrix: THREE.Matrix4, levels: number, body: THREE.Color | null) => {
    const plain = material.map?.repeat.equals(ONE) && material.map.offset.equals(ZERO);
    const mesh = new THREE.Mesh((plain && onOneTile(geometry)) || geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(matrix);
    parts.push({ mesh, levels, body });
  };
  let i = 0;
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const first = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    const body = first.name === 'Chassis' ? first.color.clone() : null;
    const material = body ? Object.assign(first.clone(), { color: WHITE.clone() }) : first;
    const [mid, far] = [light?.mid[i], light?.far[i]];
    i++;
    add(mesh.geometry, material, mesh.matrixWorld, mid && far ? FULL : EVERY, body);
    if (!mid || !far) return;
    for (const [part, level] of [[mid, MID], [far, FAR]] as const) add(part.geometry, material, file.matrixWorld.clone().multiply(part.matrix), level, body);
  });
  return parts;
}

// Materials that differ only in a colour the vertices can carry are one.
const lookOf = (m: THREE.MeshStandardMaterial): string => [m.map?.source.uuid ?? '', m.side, m.transparent, m.opacity, m.alphaTest, m.emissive.getHex(), m.emissiveIntensity, m.emissiveMap?.uuid ?? ''].join('|');

export function pourOutdoors(things: readonly Standing[], options: OutdoorOptions): Outdoors {
  const templates = new Map<ModelKey, TemplatePart[]>();
  for (const { key } of things) if (!templates.has(key)) templates.set(key, templateOf(key, options));
  const all = new THREE.Group();
  for (const parts of templates.values()) for (const { mesh } of parts) all.add(mesh);
  atlasPictures([all], SHEET_CELL);

  const buckets = new Map<string, Bucket>();
  const pieces = new Pieces<'outside'>();
  const matrix = new THREE.Matrix4();
  const normalMatrix = new THREE.Matrix3();
  const point = new THREE.Vector3();
  const tint = new THREE.Color();
  const bucketOf = (material: THREE.MeshStandardMaterial, shadow: boolean): Bucket => {
    const look = `${lookOf(material)}|${shadow}`;
    let bucket = buckets.get(look);
    if (!bucket) {
      const own = Object.assign(material.clone(), { color: WHITE.clone(), vertexColors: true });
      own.userData = {};
      // The colour varies from thing to thing; one finish does for all of them.
      if (!own.map) Object.assign(own, { roughness: 0.8, metalness: 0.05, normalMap: null, roughnessMap: null, metalnessMap: null, aoMap: null });
      buckets.set(look, (bucket = { material: own, shadow, positions: [], normals: [], uvs: [], colours: [], indices: [], parts: new PartList() }));
    }
    return bucket;
  };
  for (const thing of things) {
    const parts = templates.get(thing.key)!;
    if (parts.length === 0) continue;
    const piece = pieces.add('outside');
    for (const { mesh, levels, body } of parts) {
      const material = mesh.material as THREE.MeshStandardMaterial;
      const bucket = bucketOf(material, thing.shadow === true);
      const { positions, normals, uvs, colours, indices } = bucket;
      matrix.multiplyMatrices(thing.matrix, mesh.matrix);
      normalMatrix.getNormalMatrix(matrix);
      const { position, normal, uv, color } = mesh.geometry.attributes as Record<string, THREE.BufferAttribute | undefined>;
      if (body) thing.paint === undefined ? tint.copy(body) : tint.setHex(thing.paint, THREE.SRGBColorSpace);
      else tint.copy(material.color);
      const own = material.vertexColors ? color : undefined;
      const first = positions.length / 3;
      for (let i = 0; i < position!.count; i++) {
        point.fromBufferAttribute(position!, i).applyMatrix4(matrix);
        positions.push(point.x, point.y, point.z);
        pieces.grow(piece, point.x, point.y, point.z);
        if (normal) point.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
        else point.set(0, 1, 0);
        normals.push(point.x, point.y, point.z);
        uvs.push(uv?.getX(i) ?? 0, uv?.getY(i) ?? 0);
        colours.push(tint.r * (own?.getX(i) ?? 1), tint.g * (own?.getY(i) ?? 1), tint.b * (own?.getZ(i) ?? 1));
      }
      const index = mesh.geometry.index;
      const count = index?.count ?? position!.count;
      const [b, c] = matrix.determinant() < 0 ? [2, 1] : [1, 2];
      bucket.parts.add(piece, levels, indices.length, count);
      const vertex = (i: number) => first + (index ? index.getX(i) : i);
      for (let i = 0; i + 2 < count; i += 3) indices.push(vertex(i), vertex(i + b), vertex(i + c));
    }
  }
  const meshes = [...buckets.values()].map(({ material, shadow, positions, normals, uvs, colours, indices, parts }) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    geometry.setIndex(indices);
    const mesh = new DetailMesh(geometry, material, parts.parts, pieces);
    mesh.name = 'outdoor-things';
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    return mesh;
  });
  return { meshes, pieces, parts: [...buckets.values()].flatMap((bucket) => bucket.parts.parts) };
}
