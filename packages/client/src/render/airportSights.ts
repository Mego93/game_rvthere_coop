import { routeFrame, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture } from './signTexture';
import { landHeight, routeDistance } from './terrain';

// Our own posters: a line of words and a colour pair each.
export const POSTERS: readonly (readonly [string, string, string])[] = [
  ['SEE THE ATLAS', '#1f5f8b', '#f4e9d8'],
  ['FRESH ORANGE JUICE', '#e07b24', '#fff6e6'],
  ['DESERT NIGHTS CAMP', '#2d2a4a', '#f2c66d'],
  ['ARGAN AND HONEY', '#6b7f3a', '#f7f0d8'],
];
// m from the centre line: beyond the drivable strip.
export const BOARD_LATERAL = 33;
const BOARD_EVERY = 190;
const BOARD_FROM = 0.45;

export interface Board {
  x: number;
  y: number;
  z: number;
  yaw: number;
  poster: number;
}

export function billboards(course: BuiltCourse): Board[] {
  const frame = routeFrame(course);
  const length = course.route.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p[0] - course.route[i - 1]![0], p[1] - course.route[i - 1]![1])), 0);
  const boards: Board[] = [];
  let n = 0;
  for (let along = length * BOARD_FROM; along < length - 30; along += BOARD_EVERY, n++) {
    const p = frame.pointAt(along);
    const q = frame.pointAt(along + 1);
    const d = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const tx = (q.x - p.x) / d;
    const tz = (q.z - p.z) / d;
    const side = n % 2 === 0 ? 1 : -1;
    const x = p.x - tz * BOARD_LATERAL * side;
    const z = p.z + tx * BOARD_LATERAL * side;
    if (routeDistance(course, x, z).distance < BOARD_LATERAL - 2) continue;
    // Its face is turned to the driver coming along the road, a little toward it.
    const yaw = Math.atan2(-tx + tz * side * 0.5, -tz - tx * side * 0.5);
    boards.push({ x, y: landHeight(course, x, z), z, yaw, poster: n % POSTERS.length });
  }
  return boards;
}

function coloured(geometry: THREE.BufferGeometry, colour: number): THREE.BufferGeometry {
  const c = new THREE.Color(colour).toArray();
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => c).flat(), 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, colour: number) => coloured(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour);

// The terminal with its swept roof and the control tower, beyond the end of the road.
function terminal(): THREE.BufferGeometry {
  const parts = [box(90, 9, 22, 0, 4.5, 0, 0xd8c3a8), box(84, 4, 0.4, 0, 4.5, -11.1, 0x4a6274)];
  for (let i = -4; i <= 4; i++) parts.push(box(10.5, 1.2, 26, i * 10, 10 + Math.cos((i / 4) * (Math.PI / 2)) * 3.5, -1, 0xf1ece0));
  parts.push(box(5, 30, 5, 62, 15, 6, 0xd8c3a8), box(9, 4, 9, 62, 32, 6, 0x4a6274), box(10, 0.8, 10, 62, 34.4, 6, 0xf1ece0), box(0.3, 6, 0.3, 62, 38, 6, 0x8a8a8a));
  return mergeGeometries(parts)!;
}

// Billboards beside the second half of the airport road, and the airport itself at its end.
export function createAirportSights(course: BuiltCourse): { group: THREE.Group; dispose(): void } {
  const group = new THREE.Group();
  const owned: { dispose(): void }[] = [];
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  owned.push(solid);

  const [x0, z0] = course.route[course.route.length - 2]!;
  const [x1, z1] = course.route[course.route.length - 1]!;
  const d = Math.hypot(x1 - x0, z1 - z0) || 1;
  const hall = new THREE.Mesh(terminal(), solid);
  const x = x1 + ((x1 - x0) / d) * 150;
  const z = z1 + ((z1 - z0) / d) * 150;
  hall.position.set(x, landHeight(course, x, z), z);
  hall.rotation.y = Math.atan2((x1 - x0) / d, (z1 - z0) / d);
  hall.name = 'terminal';
  group.add(hall);
  owned.push(hall.geometry);

  const boards = billboards(course);
  const post = mergeGeometries([box(0.25, 4, 0.25, -2.6, 2, -0.15, 0x6d6a66), box(0.25, 4, 0.25, 2.6, 2, -0.15, 0x6d6a66), box(7.6, 3.8, 0.15, 0, 5.4, -0.1, 0x6d6a66)])!;
  owned.push(post);
  const height = 128;
  const atlas = canvasTexture(256, height * POSTERS.length, (context) => {
    POSTERS.forEach(([words, ground, ink], i) => {
      const y = i * height;
      context.fillStyle = ground;
      context.fillRect(0, y, 256, height);
      context.fillStyle = ink;
      context.beginPath();
      context.arc(200, y + 46, 22, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.moveTo(0, y + 100);
      context.lineTo(70, y + 40);
      context.lineTo(120, y + 84);
      context.lineTo(160, y + 56);
      context.lineTo(256, y + 100);
      context.fill();
      context.font = 'bold 22px sans-serif';
      context.textAlign = 'center';
      context.fillText(words, 128, y + 122, 240);
    });
  });
  const face = atlas ? new THREE.MeshBasicMaterial({ map: atlas }) : null;
  if (atlas && face) owned.push(atlas, face);
  // All the frames are one mesh and all the faces another.
  const frames: THREE.BufferGeometry[] = [];
  const faces: THREE.BufferGeometry[] = [];
  const stand = new THREE.Matrix4();
  for (const board of boards) {
    stand.makeRotationY(board.yaw).setPosition(board.x, board.y, board.z);
    frames.push(post.clone().applyMatrix4(stand));
    const plane = new THREE.PlaneGeometry(7.2, 3.6).translate(0, 5.4, 0.01);
    const uv = plane.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (board.poster + 1 - uv.getY(i)) / POSTERS.length);
    faces.push(plane.applyMatrix4(stand));
  }
  for (const [list, material, name] of [[frames, solid, 'billboard-frames'], [faces, face, 'billboard-faces']] as const) {
    if (list.length === 0 || !material) continue;
    const merged = mergeGeometries(list)!;
    owned.push(merged);
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = name;
    group.add(mesh);
  }
  for (const geometry of [...frames, ...faces]) geometry.dispose();
  return { group, dispose: () => owned.forEach((o) => o.dispose()) };
}
