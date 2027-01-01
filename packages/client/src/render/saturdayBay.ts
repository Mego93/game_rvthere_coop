import { BAY_FRONT } from '@lodgy/shared';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { atlasPictures, mergeStatic } from './mergeStatic';
import type { ModelKey } from './modelManifest';
import { fitted, hasModel, instantiate, shadowed } from './models';
import { canvasTexture } from './signTexture';

// The rental company's return bay at the edge of the airport, at the end of the road.

// The rental company, a name of our own.
export const RENTAL_NAME = 'AVIDE';
const LODGY: ModelKey = 'vehicle.lodgy.real';
export const BAY_CARS: readonly ModelKey[] = ['quarter.car-compact', 'quarter.car-sedan', 'quarter.car-hatch', 'quarter.car-wagon', LODGY];

// Those back before this one, nose to the lane: model, side, stall and paint.
const PARKED: readonly (readonly [ModelKey, -1 | 1, number, number])[] = [
  ['quarter.car-sedan', 1, -6.2, 0xb8322a],
  [LODGY, 1, -3.1, 0x2f6fb0],
  ['quarter.car-hatch', 1, 3.1, 0xe0a52c],
  ['quarter.car-wagon', 1, 6.2, 0x8b939c],
  ['quarter.car-compact', 1, 11, 0x2f7d5a],
  ['quarter.car-compact', -1, 3.1, 0xd9d6cf],
  [LODGY, -1, 6.2, 0x7a2b30],
  ['quarter.car-sedan', -1, 9.3, 0x33486b],
];
// m between two stalls' lines, and where the painted rows lie.
const STALL = 3.1;
const STALLS: readonly { side: -1 | 1; z: number }[] = [...[-6.2, -3.1, 0, 3.1, 6.2].map((z) => ({ side: 1 as const, z })), ...[3.1, 6.2, 9.3, 12.4].map((z) => ({ side: -1 as const, z }))];
// The paved ground, in the bay's frame.
const APRON = { halfWidth: 15, from: -21, to: 19 };
const FRONT = -BAY_FRONT;
// The canopy over the returned cars: where its axis stands, its curve and its length.
const CANOPY = { x: 8.9, y: 3.1, radius: 4.6, arc: 1.34, long: 16.4 };
// m round the canopy from within which a high camera looks down on its roof.
const CANOPY_MARGIN = 2.5;

// In the bay's frame: whether a camera there is over or inside the roof, which would fill the screen.
export function canopyHidden(x: number, y: number, z: number): boolean {
  const half = CANOPY.radius * Math.sin(CANOPY.arc / 2);
  return y > CANOPY.y - 0.2 && Math.abs(x - CANOPY.x) < half + CANOPY_MARGIN && Math.abs(z) < CANOPY.long / 2 + CANOPY_MARGIN;
}

// Positions and normals in plain floats with one colour each, so that pieces of any make go into one mesh.
export function piece(from: THREE.BufferGeometry, colour: THREE.Color | ((i: number) => THREE.Color), matrix?: THREE.Matrix4): THREE.BufferGeometry {
  const flat = from.index ? from.toNonIndexed() : from;
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const read = flat.getAttribute(name);
    const values = new Float32Array(read.count * 3);
    for (let i = 0; i < read.count; i++) values.set([read.getX(i), read.getY(i), read.getZ(i)], i * 3);
    out.setAttribute(name, new THREE.BufferAttribute(values, 3));
  }
  const count = out.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const c = typeof colour === 'function' ? colour(i) : colour;
    colours.set([c.r, c.g, c.b], i * 3);
  }
  out.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  if (matrix) out.applyMatrix4(matrix);
  if (flat !== from) flat.dispose();
  return out;
}

// A car's meshes with its colours in the vertices and its bodywork painted: the Lodgy names its paint, the traffic's cars have theirs at 0.8 grey.
export function carPieces(car: THREE.Object3D, colour: number): THREE.BufferGeometry[] {
  const paint = new THREE.Color(colour);
  const own = new THREE.Color();
  const pieces: THREE.BufferGeometry[] = [];
  car.updateMatrixWorld(true);
  car.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const material = mesh.material as THREE.MeshStandardMaterial;
    const flat = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const read = flat.getAttribute('color');
    const at = (i: number) => {
      if (material.name === 'Paint') return paint;
      if (!read) return material.color;
      own.setRGB(read.getX(i), read.getY(i), read.getZ(i));
      const body = material.name === 'paint' && [own.r, own.g, own.b].every((part) => part > 0.75 && part < 0.85);
      return body ? paint : own.multiply(material.color);
    };
    pieces.push(piece(flat, at, mesh.matrixWorld));
    if (flat !== mesh.geometry) flat.dispose();
  });
  return pieces;
}

// The apron's paint: slabs, stall lines and numbers, tyre marks and the lamps' light on the ground.
function apronPicture(lamps: readonly (readonly [number, number])[]): THREE.Texture | null {
  const wide = APRON.halfWidth * 2;
  const long = APRON.to - APRON.from;
  return canvasTexture(768, 1024, (c, width, height) => {
    const scale = width / wide;
    const along = height / long;
    const px = (x: number) => (x + APRON.halfWidth) * scale;
    const py = (z: number) => (z - APRON.from) * along;
    c.fillStyle = '#8f8a83';
    c.fillRect(0, 0, width, height);
    // Grain, always the same.
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = i % 2 ? 'rgba(60, 55, 50, 0.16)' : 'rgba(225, 218, 205, 0.16)';
      c.fillRect((i * 331) % width, (i * 197) % height, 3, 3);
    }
    c.strokeStyle = 'rgba(70, 64, 58, 0.55)';
    c.lineWidth = 2;
    for (let x = -APRON.halfWidth; x <= APRON.halfWidth; x += 5) c.strokeRect(px(x), -2, 0, height + 4);
    for (let z = APRON.from; z <= APRON.to; z += 5) c.strokeRect(-2, py(z), width + 4, 0);
    // The stalls, numbered from the far end.
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `800 ${Math.round(scale * 0.9)}px system-ui, sans-serif`;
    STALLS.forEach(({ side, z }, n) => {
      c.strokeStyle = '#efece4';
      c.lineWidth = 4;
      for (const edge of [z - STALL / 2, z + STALL / 2]) {
        c.beginPath();
        c.moveTo(px(side * 6), py(edge));
        c.lineTo(px(side * 12), py(edge));
        c.stroke();
      }
      c.save();
      c.translate(px(side * 6.9), py(z));
      c.rotate((-side * Math.PI) / 2);
      c.fillStyle = '#f2c230';
      c.fillText(String(n + 1).padStart(2, '0'), 0, 0);
      c.restore();
    });
    // Hatching before the terminal's doors.
    c.save();
    c.beginPath();
    c.rect(px(-5), py(FRONT + 0.6), 10 * scale, 2.6 * along);
    c.clip();
    c.strokeStyle = '#f2c230';
    c.lineWidth = 9;
    for (let x = -8; x < 8; x += 1.1) {
      c.beginPath();
      c.moveTo(px(x), py(FRONT + 3.4));
      c.lineTo(px(x + 2.6), py(FRONT + 0.4));
      c.stroke();
    }
    c.restore();
    // Where others have braked and turned in.
    const marks: [number, number, number, number, number, number][] = [[-1.4, 18, -1.6, 9, -1.1, 3], [1.1, 18, 0.9, 9, 1.5, 3], [2.5, 11, 4.5, 6.5, 8.5, 6.2], [3, 13, 5.2, 8.5, 9, 7.6], [-2.4, 13, -5, 10, -8.8, 9.3], [-3.6, 2, -5, -2, -9, -1]];
    c.lineCap = 'round';
    for (const [x0, z0, cx, cz, x1, z1] of marks) {
      c.strokeStyle = 'rgba(30, 26, 24, 0.33)';
      c.lineWidth = scale * 0.24;
      c.beginPath();
      c.moveTo(px(x0), py(z0));
      c.quadraticCurveTo(px(cx), py(cz), px(x1), py(z1));
      c.stroke();
    }
    for (const [x, z, r] of [[9, 0, 0.7], [8.4, -6, 0.35], [-9.3, 12.4, 0.55]] as const) {
      c.fillStyle = 'rgba(35, 30, 28, 0.3)';
      c.beginPath();
      c.ellipse(px(x), py(z), r * scale, r * along * 0.7, 0.5, 0, Math.PI * 2);
      c.fill();
    }
    for (const [x, z] of lamps) {
      const glow = c.createRadialGradient(px(x), py(z), 0, px(x), py(z), scale * 3.4);
      glow.addColorStop(0, 'rgba(255, 214, 140, 0.45)');
      glow.addColorStop(1, 'rgba(255, 214, 140, 0)');
      c.fillStyle = glow;
      c.fillRect(px(x) - scale * 3.4, py(z) - scale * 3.4, scale * 6.8, scale * 6.8);
    }
  });
}

// The terminal's glass front: lit inside, people behind it, the doors in the middle.
function frontPicture(): THREE.Texture | null {
  return canvasTexture(1024, 208, (c, width, height) => {
    const sky = c.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#1d3347');
    sky.addColorStop(0.55, '#4a6b80');
    sky.addColorStop(1, '#c79a5f');
    c.fillStyle = sky;
    c.fillRect(0, 0, width, height);
    c.fillStyle = 'rgba(255, 224, 160, 0.85)';
    for (let x = 14; x < width; x += 52) c.fillRect(x, 22 + (x % 3) * 3, 26, 5);
    // Travellers inside, with their bags.
    c.fillStyle = 'rgba(30, 26, 34, 0.75)';
    for (let i = 0; i < 26; i++) {
      const x = (i * 233) % width;
      const tall = 52 + (i % 5) * 4;
      c.beginPath();
      c.arc(x, height - tall - 8, 7, 0, Math.PI * 2);
      c.fill();
      c.fillRect(x - 8, height - tall, 16, tall * 0.55);
      c.fillRect(x - 7, height - tall * 0.45, 5, tall * 0.45);
      c.fillRect(x + 2, height - tall * 0.45, 5, tall * 0.45);
      if (i % 2) c.fillRect(x + 11, height - 24, 13, 20);
    }
    // Glints across the panes.
    c.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let x = 0; x < width; x += 170) {
      c.beginPath();
      c.moveTo(x, height);
      c.lineTo(x + 90, 0);
      c.lineTo(x + 126, 0);
      c.lineTo(x + 36, height);
      c.fill();
    }
    c.fillStyle = '#c9ccd0';
    for (let x = 0; x <= width; x += 40) c.fillRect(x - 2, 0, 4, height);
    for (const y of [0, 62, height - 6]) c.fillRect(0, y, width, 6);
    // The sliding doors.
    const door = width * 0.34;
    c.fillStyle = '#0f1a26';
    c.fillRect((width - door) / 2, 68, door, height - 68);
    for (let i = 0; i < 4; i++) {
      const x = (width - door) / 2 + 8 + (i * (door - 16)) / 4;
      c.fillStyle = '#8fb6c9';
      c.fillRect(x + 4, 96, (door - 16) / 4 - 8, height - 102);
      c.fillStyle = '#e8eaec';
      c.fillRect(x + (door - 16) / 8 - 2, 96, 3, height - 102);
    }
    c.fillStyle = '#f2c230';
    c.font = '800 20px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText('ENTRÉE · ENTRANCE', width / 2, 87);
  });
}

export function returnBayScene(lite: boolean): { group: THREE.Group; dispose(): void } {
  const group = new THREE.Group();
  group.name = 'return-bay';
  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T): T => (owned.push(thing), thing);
  const still = new THREE.Group();
  group.add(still);
  const materials = new Map<number, THREE.MeshStandardMaterial>();
  const paint = (colour: number) => {
    let material = materials.get(colour);
    if (!material) materials.set(colour, (material = keep(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.75 }))));
    return material;
  };
  const add = (geometry: THREE.BufferGeometry, colour: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(keep(geometry), paint(colour));
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    still.add(mesh);
    return mesh;
  };
  const picture = (map: THREE.Texture | null, width: number, height: number, x: number, y: number, z: number, more: THREE.MeshStandardMaterialParameters = {}) => {
    if (!map) return null;
    keep(map);
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(width, height)), keep(new THREE.MeshStandardMaterial({ map, roughness: 0.8, ...more })));
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const onGround = (mesh: THREE.Mesh | null, offset: number) => {
    if (!mesh) return;
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    const material = mesh.material as THREE.MeshStandardMaterial;
    material.polygonOffset = true;
    material.polygonOffsetFactor = material.polygonOffsetUnits = offset;
  };

  const lamps: [number, number][] = [[-5.6, -10.8], [5.6, -10.8], [-5.6, 14], [5.6, 14], [-12.6, -1], [12.6, 14]];
  onGround(picture(apronPicture(lamps), APRON.halfWidth * 2, APRON.to - APRON.from, 0, 0.02, (APRON.to + APRON.from) / 2), -1);

  // The lane: its frame, the stripes that end it and the word one drives onto.
  const floor = canvasTexture(512, 1024, (c, width, height) => {
    c.fillStyle = 'rgba(52, 50, 54, 1)';
    c.fillRect(0, 0, width, height);
    c.strokeStyle = '#f2c230';
    c.lineWidth = 18;
    c.strokeRect(24, 24, width - 48, height - 48);
    c.save();
    c.beginPath();
    c.rect(33, 33, width - 66, 150);
    c.clip();
    c.lineWidth = 34;
    for (let x = -200; x < width + 200; x += 84) {
      c.beginPath();
      c.moveTo(x, 200);
      c.lineTo(x + 170, 20);
      c.stroke();
    }
    c.restore();
    c.fillStyle = '#f4f1e8';
    c.textAlign = 'center';
    c.font = '800 96px system-ui, sans-serif';
    c.fillText('RETOUR', width / 2, 470, width * 0.8);
    c.font = '700 58px system-ui, sans-serif';
    c.fillText('CAR RETURN', width / 2, 548, width * 0.8);
    // The arrow in.
    c.beginPath();
    c.moveTo(width / 2, 660);
    c.lineTo(width / 2 + 90, 770);
    c.lineTo(width / 2 + 34, 770);
    c.lineTo(width / 2 + 34, 900);
    c.lineTo(width / 2 - 34, 900);
    c.lineTo(width / 2 - 34, 770);
    c.lineTo(width / 2 - 90, 770);
    c.fill();
    c.strokeStyle = 'rgba(14, 12, 14, 0.4)';
    c.lineWidth = 15;
    for (const x of [width * 0.33, width * 0.66]) {
      c.beginPath();
      c.moveTo(x, height);
      c.bezierCurveTo(x - 14, 800, x + 12, 640, x - 4, 560);
      c.stroke();
    }
  });
  onGround(picture(floor, 8.6, 18.6, 0, 0.035, 0), -3);

  // Kerbs in red and white that lead in.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) add(new RoundedBoxGeometry(0.34, 0.2, 1.22, lite ? 1 : 2, 0.07), i % 2 ? 0xe9e6dc : 0xb8322a, side * 4.7, 0.1, 10.2 + i * 1.25);
  }

  // The edge of the airport: a low wall with railings down both sides.
  const long = APRON.to - FRONT;
  const middle = (APRON.to + FRONT) / 2;
  for (const side of [-1, 1]) {
    const x = side * 14.6;
    add(new THREE.BoxGeometry(0.35, 0.7, long), 0xd9b99a, x, 0.35, middle);
    add(new RoundedBoxGeometry(0.5, 0.14, long, 1, 0.05), 0xf1ece0, x, 0.77, middle);
    for (let z = FRONT + 0.4; z < APRON.to; z += 0.45) add(new THREE.BoxGeometry(0.05, 1, 0.05), 0x3b3e46, x, 1.3, z);
    add(new THREE.BoxGeometry(0.08, 0.07, long), 0x3b3e46, x, 1.82, middle);
    for (let z = FRONT + 0.2; z <= APRON.to; z += 5.4) {
      add(new RoundedBoxGeometry(0.55, 2, 0.55, 1, 0.08), 0xd9b99a, x, 1, z);
      add(new THREE.SphereGeometry(0.2, 10, 8), 0xf1ece0, x, 2.15, z);
    }
    // Planted beds at the wall's foot: stone edging, soil and flowers among the hedges.
    for (const [from, to] of [[-15.5, -8], [-7, 0.5], [11.5, 18]] as const) {
      const bed = side * 13.5;
      add(new RoundedBoxGeometry(1.7, 0.28, to - from, 1, 0.08), 0xc9b79c, bed, 0.14, (from + to) / 2);
      add(new THREE.BoxGeometry(1.4, 0.06, to - from - 0.3), 0x4a3426, bed, 0.29, (from + to) / 2);
      for (let z = from + 0.35, i = 0; z < to - 0.2; z += 0.42, i++) add(new THREE.IcosahedronGeometry(0.13 + (i % 3) * 0.025, 1), [0xd83a7c, 0xf2a22c, 0xe9e6dc, 0xc7352c][(i * 7) % 4]!, bed - side * (0.45 + (i % 2) * 0.12), 0.38, z);
    }
  }

  // The canopy over the cars that are back already: a curved roof of ribbed sheets on posts between the stalls.
  for (const z of [-7.75, -1.55, 1.55, 7.75]) {
    for (const x of [6.1, 11.7]) add(new THREE.CylinderGeometry(0.07, 0.09, 3.1, 10), 0x50545c, x, 1.55, z);
    add(new THREE.CylinderGeometry(0.05, 0.05, 5.7, 8).rotateZ(Math.PI / 2), 0x50545c, 8.9, 3.08, z);
  }
  const ribs = canvasTexture(64, 64, (c) => {
    c.fillStyle = '#4b2e73';
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#5f3d8d';
    c.fillRect(0, 0, 30, 64);
    c.fillStyle = '#f2c230';
    c.fillRect(0, 58, 64, 6);
  });
  if (ribs) {
    keep(ribs);
    ribs.wrapS = THREE.RepeatWrapping;
    ribs.repeat.set(22, 1);
  }
  const { radius, arc } = CANOPY;
  const roof = new THREE.Mesh(keep(new THREE.CylinderGeometry(radius, radius, CANOPY.long, 14, 1, true, -arc / 2, arc)), keep(new THREE.MeshStandardMaterial({ map: ribs, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide })));
  // Its axis along the road, its crown up; the ribs run over the curve.
  roof.rotation.set(-Math.PI / 2, 0, 0);
  roof.position.set(CANOPY.x, CANOPY.y - radius * Math.cos(arc / 2), 0);
  const uv = roof.geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  roof.castShadow = true;
  roof.name = 'canopy-roof';
  // Nothing of it for such a camera; its shadow is drawn apart and stays.
  const eye = new THREE.Vector3();
  roof.onBeforeRender = (_renderer, _scene, camera) => {
    group.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
    if (canopyHidden(eye.x, eye.y, eye.z)) roof.geometry.drawRange.count = 0;
  };
  roof.onAfterRender = () => {
    roof.geometry.drawRange.count = Infinity;
  };
  group.add(roof);

  // The terminal's face behind: plinth, glass, pilasters, the name over the doors and a waved roof.
  picture(frontPicture(), 29.2, 6, 0, 3.3, FRONT, { emissive: 0x333333 });
  add(new THREE.BoxGeometry(30, 0.3, 0.7), 0x8d8a85, 0, 0.15, FRONT - 0.2);
  for (const x of [-14.6, -9.8, -5.1, 5.1, 9.8, 14.6]) add(new RoundedBoxGeometry(0.55, 6.4, 0.55, 1, 0.1), 0xd9c3a2, x, 3.2, FRONT + 0.15);
  add(new RoundedBoxGeometry(30.2, 1.7, 1, 2, 0.1), 0xd9c3a2, 0, 7.1, FRONT - 0.2);
  add(new THREE.BoxGeometry(30.2, 0.14, 1.1), 0x9a5a3c, 0, 6.3, FRONT - 0.15);
  for (let i = -4; i <= 4; i++) add(new RoundedBoxGeometry(3.6, 0.35, 3.4, 1, 0.12), 0xf1ece0, i * 3.4, 8.25 + Math.cos((i / 4) * (Math.PI / 2)) * 1.1, FRONT + 0.2).rotation.z = Math.sin((i / 4) * (Math.PI / 2)) * -0.2;
  // A canopy over the doors.
  add(new RoundedBoxGeometry(11, 0.22, 2.2, 1, 0.08), 0x4a6274, 0, 3.9, FRONT + 1.1);
  for (const x of [-5.2, 5.2]) add(new THREE.CylinderGeometry(0.06, 0.06, 3.9, 8), 0x50545c, x, 1.95, FRONT + 2);
  const name = canvasTexture(1024, 80, (c, width, height) => {
    c.fillStyle = '#23384c';
    c.fillRect(0, 0, width, height);
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '800 46px system-ui, sans-serif';
    c.fillText('✈  AÉROPORT  ·  DÉPARTS  ·  DEPARTURES', width / 2, height / 2 + 2, width - 30);
  });
  picture(name, 15, 1.15, 0, 7.1, FRONT + 0.32, { emissive: 0x333333 });

  // The sign one drives up to.
  for (const x of [-5.9, 5.9]) add(new THREE.CylinderGeometry(0.12, 0.15, 5.4, 12), 0x50545c, x, 2.7, -11);
  add(new RoundedBoxGeometry(12.2, 1.9, 0.18, 2, 0.08), 0x4b2e73, 0, 4.9, -11.06);
  const banner = canvasTexture(1024, 160, (c, width, height) => {
    c.fillStyle = '#4b2e73';
    c.fillRect(0, 0, width, height);
    c.fillStyle = '#f2c230';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.font = 'italic 900 112px system-ui, sans-serif';
    c.fillText(RENTAL_NAME, 36, 84, 360);
    c.fillStyle = '#ffffff';
    c.font = '800 54px system-ui, sans-serif';
    c.fillText('Retour des véhicules', 430, 56, 560);
    c.font = '600 34px system-ui, sans-serif';
    c.fillStyle = '#e4d8f2';
    c.fillText('We always find a scratch.', 430, 116, 560);
  });
  picture(banner, 11.8, 1.85, 0, 4.9, -10.95, { emissive: 0x222222 });

  // The counter's own sign, over the booth.
  const board = canvasTexture(384, 96, (c, width, height) => {
    c.fillStyle = '#f2c230';
    c.fillRect(0, 0, width, height);
    c.fillStyle = '#4b2e73';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'italic 900 58px system-ui, sans-serif';
    c.fillText(`${RENTAL_NAME} · LOCATION`, width / 2, 52, width - 24);
  });
  const small = picture(board, 2.8, 0.7, -6.75, 2.75, -3);
  if (small) small.rotation.y = Math.PI / 2;

  // The key drop box, at the lane's side where one steps out.
  add(new THREE.CylinderGeometry(0.09, 0.12, 0.7, 10), 0x50545c, -5.3, 0.35, -6.4);
  add(new RoundedBoxGeometry(0.66, 0.9, 0.46, 2, 0.09), 0x4b2e73, -5.3, 1.15, -6.4);
  add(new RoundedBoxGeometry(0.74, 0.1, 0.56, 1, 0.04), 0xf2c230, -5.3, 1.64, -6.4);
  const keys = canvasTexture(128, 160, (c, width, height) => {
    c.fillStyle = '#4b2e73';
    c.fillRect(0, 0, width, height);
    c.fillStyle = '#14101a';
    c.fillRect(24, 22, width - 48, 12);
    c.strokeStyle = '#f2c230';
    c.lineWidth = 9;
    c.beginPath();
    c.arc(44, 78, 18, 0, Math.PI * 2);
    c.moveTo(62, 78);
    c.lineTo(108, 78);
    c.moveTo(92, 78);
    c.lineTo(92, 96);
    c.moveTo(106, 78);
    c.lineTo(106, 92);
    c.stroke();
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.font = '800 24px system-ui, sans-serif';
    c.fillText('CLÉS', width / 2, 124);
    c.fillText('KEY DROP', width / 2, 150, width - 8);
  });
  picture(keys, 0.56, 0.7, -5.3, 1.15, -6.165);
  if (keys) {
    const side = picture(keys.clone(), 0.4, 0.5, -4.965, 1.15, -6.4);
    if (side) side.rotation.y = Math.PI / 2;
  }

  // The prop library's own.
  const stand = (key: ModelKey, x: number, z: number, yaw: number) => {
    const model = hasModel(key) ? instantiate(key) : null;
    if (!model) return;
    const placed = fitted(model, {}, yaw);
    placed.position.set(x, 0, z);
    shadowed(placed);
    still.add(placed);
  };
  stand('airport.boothGuard', -8.2, -3, Math.PI / 2);
  stand('airport.rentalOffice', -10.2, -10, Math.PI / 2);
  for (const [x, z] of lamps) stand('airport.lampPost', x, z, 0);
  for (const side of [-1, 1]) {
    for (const z of [-9.3, -4.65, 1.55, 7.75]) stand('airport.bollard', side * 5.3, z, 0);
    for (const z of [-13.5, -10.5, -5, -1.5, 14.5]) stand('airport.hedge', side * 13.75, z, Math.PI / 2);
    for (const z of [-8.6, 1.2, 11]) stand('airport.planterUrn', side * 13.4, z, 0);
    stand('airport.planterUrn', side * 4.3, FRONT + 2.2, 0);
  }
  stand('airport.palmSlim', -12.8, 16.8, 0);
  stand('airport.palmSlim', 12.8, -16.8, 1.7);
  stand('airport.palmTall', -12.8, -16.8, 0.6);
  stand('airport.palmTall', 12.8, 16.8, 2.4);
  stand('airport.crowdBarrier', -6.2, 0, Math.PI / 2);
  stand('airport.bin', -5.8, -1.6, Math.PI / 2);
  stand('airport.bin', 5.4, -16.4, 0);
  stand('airport.bench', -8.6, -16.6, 0);
  stand('airport.bench', 8.6, -16.6, 0);
  // The trolleys left nested, and one still loaded.
  for (let i = 0; i < 4; i++) stand('airport.luggageTrolley', 7.2 + i * 0.42, -12.6, Math.PI / 2);
  stand('airport.luggageTrolley', -5.9, -14.4, 2.4);
  stand('airport.suitcaseStack', -6.9, -15.2, 0.5);
  stand('airport.suitcaseRolling', -4.9, -14.9, -0.4);
  for (const [x, z] of [[-4.9, -10.2], [4.9, -10.2], [-5.6, 10], [5.6, 10]] as const) stand('airport.trafficCone', x, z, 0);
  atlasPictures([still], lite ? 128 : 256);
  mergeStatic(group, [still]);

  // All the parked cars in one mesh.
  const bodies: THREE.BufferGeometry[] = [];
  for (const [key, side, z, colour] of PARKED) {
    const model = hasModel(key) ? instantiate(key) : null;
    if (!model) continue;
    const car = fitted(model, {}, side * (Math.PI / 2));
    car.position.set(side * 8.9, 0, z);
    bodies.push(...carPieces(car, colour));
  }
  if (bodies.length > 0) {
    const cars = new THREE.Mesh(keep(mergeGeometries(bodies)!), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 })));
    for (const one of bodies) one.dispose();
    cars.name = 'parked-cars';
    cars.castShadow = cars.receiveShadow = true;
    group.add(cars);
  }

  // The lamps are lit: a halo at each head.
  const halo = canvasTexture(64, 64, (c) => {
    const glow = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'rgba(255, 244, 214, 1)');
    glow.addColorStop(0.25, 'rgba(255, 210, 130, 0.75)');
    glow.addColorStop(1, 'rgba(255, 190, 100, 0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, 64, 64);
  });
  if (halo) {
    keep(halo);
    const heads = keep(new THREE.BufferGeometry().setFromPoints(lamps.map(([x, z]) => new THREE.Vector3(x, 4.75, z))));
    group.add(new THREE.Points(heads, keep(new THREE.PointsMaterial({ map: halo, size: 1.7, transparent: true, depthWrite: false }))));
  }
  return { group, dispose: () => owned.forEach((thing) => thing.dispose()) };
}
