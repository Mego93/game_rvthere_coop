import { CHARACTER_NAMES, DRESSING_PLACES, THING_LIT, type CharacterId, type ClothingKind, type Thing, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FRIDAY_CLOTHES, thingColour } from './fridayClothes';
import { thingGeometry } from './fridayShapes';

export interface Holder {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

// Where a thing lies, or null while somebody has it.
export function thingSpot(thing: Thing): { x: number; y: number; z: number; yaw: number } | null {
  const { at } = thing;
  if ('place' in at) return DRESSING_PLACES[at.place] ?? null;
  return 'floor' in at ? { ...at.floor, yaw: (at.floor.x * 7 + at.floor.z * 3) % 6.3 } : null;
}

// The names to show: things lying within reach of the torch, the nearest first, at most three.
export function litThings(things: readonly Thing[], feet: Vec3, yaw: number): number[] {
  const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
  return things
    .flatMap((thing, index) => {
      const at = thingSpot(thing);
      if (!at || Math.abs(at.y - feet.y) > 2) return [];
      const [dx, dz] = [at.x - feet.x, at.z - feet.z];
      const distance = Math.hypot(dx, dz);
      // At his feet the torch's pool reaches it whichever way he faces.
      return distance <= THING_LIT && (distance < 1.3 || dx * fx + dz * fz > distance * 0.5) ? [{ index, distance }] : [];
    })
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3)
    .map((entry) => entry.index);
}

const carrierOf = (thing: Thing): CharacterId | null => ('held' in thing.at ? thing.at.held : 'worn' in thing.at ? thing.at.worn : null);
const FLIGHT_SECONDS = 0.55;
const CHEST = 1.05;

export interface FridayThings {
  group: THREE.Group;
  // `holders` are the friends' feet and yaw; `viewer` is the local player, for the names.
  update(args: { things: readonly Thing[]; holders: ReadonlyMap<CharacterId, Holder>; viewer: Holder | null; self: CharacterId | null; now: number }): void;
  dispose(): void;
}

export function nameTexture(name: string, colour: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.fillStyle = 'rgba(14, 12, 18, 0.82)';
  context.beginPath();
  context.roundRect(4, 4, 248, 56, 28);
  context.fill();
  context.fillStyle = colour;
  context.beginPath();
  context.arc(34, 32, 13, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#ffffff';
  context.font = '700 32px system-ui, sans-serif';
  context.textBaseline = 'middle';
  context.textAlign = 'center';
  context.fillText(name, 144, 34, 180);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createFridayThings(lite = false): FridayThings {
  const group = new THREE.Group();
  group.name = 'friday-things';
  // A little of its own colour, so a thing at the edge of the torch is not lost in the dark.
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.05;');
  };
  material.customProgramCacheKey = () => 'friday-thing';
  const shapes = new Map<string, THREE.BufferGeometry>();
  const shape = (thing: { owner: CharacterId; kind: ClothingKind }) => {
    const key = `${thing.owner} ${thing.kind}`;
    let found = shapes.get(key);
    if (!found) shapes.set(key, (found = thingGeometry(thing.kind, thingColour(thing.owner, thing.kind), FRIDAY_CLOTHES[thing.owner].size, lite)));
    return found;
  };

  // Everything lying, as one mesh made anew when something is taken or dropped.
  const lying = new THREE.Mesh(new THREE.BufferGeometry(), material);
  lying.name = 'lying';
  lying.receiveShadow = true;
  group.add(lying);
  let laid = '';
  const relay = (things: readonly Thing[]) => {
    const key = JSON.stringify(things.map((thing) => [thing.owner, thing.kind, thingSpot(thing)]));
    if (key === laid) return;
    laid = key;
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const pieces = things.flatMap((thing) => {
      const at = thingSpot(thing);
      if (!at) return [];
      turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, at.yaw);
      return [shape(thing).clone().applyMatrix4(matrix.compose(new THREE.Vector3(at.x, at.y + 0.008, at.z), turn, new THREE.Vector3(1, 1, 1)))];
    });
    lying.geometry.dispose();
    lying.geometry = pieces.length ? mergeGeometries(pieces)! : new THREE.BufferGeometry();
    lying.visible = pieces.length > 0;
    for (const piece of pieces) piece.dispose();
  };

  const loose = new Map<string, THREE.Mesh>();
  const flights = new Map<string, { from: CharacterId; to: CharacterId; start: number }>();
  const before = new Map<string, CharacterId | null>();
  const labels = Array.from({ length: 3 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false }));
    sprite.scale.set(0.72, 0.18, 1);
    sprite.visible = false;
    group.add(sprite);
    return sprite;
  });
  const names = new Map<CharacterId, THREE.Texture | null>();
  const chest = (holder: Holder, out: THREE.Vector3) => out.set(holder.x - Math.sin(holder.yaw) * 0.42, holder.y + CHEST, holder.z - Math.cos(holder.yaw) * 0.42);
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();

  return {
    group,
    update({ things, holders, viewer, self, now }) {
      relay(things);
      const seen = new Set<string>();
      for (const thing of things) {
        const key = `${thing.owner} ${thing.kind}`;
        const carrier = carrierOf(thing);
        const was = before.get(key);
        // It left one friend for another: it flies.
        if (was && carrier && was !== carrier) flights.set(key, { from: was, to: carrier, start: now });
        before.set(key, carrier);
        const flight = flights.get(key);
        const t = flight ? (now - flight.start) / FLIGHT_SECONDS : 1;
        if (t >= 1) flights.delete(key);
        const held = 'held' in thing.at ? holders.get(thing.at.held) : undefined;
        const flying = t < 1 && holders.has(flight!.from) && holders.has(flight!.to);
        if (!flying && !held) continue;
        // In his own hands as he sees them, lower and further off, so it does not fill the view.
        let mesh = loose.get(key);
        if (!mesh) {
          loose.set(key, (mesh = new THREE.Mesh(shape(thing), material)));
          group.add(mesh);
        }
        seen.add(key);
        if (flying) {
          chest(holders.get(flight!.from)!, from);
          chest(holders.get(flight!.to)!, to);
          mesh.position.lerpVectors(from, to, t).y += Math.sin(Math.PI * t) * 0.9;
          mesh.rotation.set(t * 7, t * 4, t * 3);
        } else {
          chest(held!, mesh.position);
          if (thing.at && 'held' in thing.at && thing.at.held === self) mesh.position.y -= 0.22;
          mesh.rotation.set(0.5, held!.yaw + Math.PI, Math.sin(now * 3) * 0.05);
        }
        mesh.scale.setScalar(0.8);
      }
      for (const [key, mesh] of loose) {
        if (seen.has(key)) continue;
        group.remove(mesh);
        loose.delete(key);
      }
      const lit = viewer ? litThings(things, viewer, viewer.yaw) : [];
      labels.forEach((label, i) => {
        const thing = lit[i] === undefined ? undefined : things[lit[i]!];
        const at = thing && thingSpot(thing);
        label.visible = at !== null && at !== undefined;
        if (!thing || !at) return;
        if (!names.has(thing.owner)) names.set(thing.owner, nameTexture(CHARACTER_NAMES[thing.owner], FRIDAY_CLOTHES[thing.owner].pyjamas));
        const map = names.get(thing.owner) ?? null;
        if (label.material.map !== map) {
          label.material.map = map;
          label.material.needsUpdate = true;
        }
        label.position.set(at.x, at.y + 0.34 + i * 0.02, at.z);
      });
    },
    dispose() {
      lying.geometry.dispose();
      for (const geometry of shapes.values()) geometry.dispose();
      for (const label of labels) label.material.dispose();
      for (const texture of names.values()) texture?.dispose();
      material.dispose();
    },
  };
}
