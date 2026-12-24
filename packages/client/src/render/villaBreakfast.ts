import { VILLA_FLOOR } from '@lodgy/shared';
import * as THREE from 'three';
import { atlasPictures, mergeStatic } from './mergeStatic';
import { fitted, hasModel, instantiate } from './models';
import { Kit, painted } from './villaKit';
import type { WednesdayModel } from './wednesdayModels';

// The long table of the breakfast room: its middle and its top.
const TABLE = { x: -8.5, y: VILLA_FLOOR.house + 0.78, z: -11.4 };
const PLACES: readonly (readonly [number, number])[] = [[-1.2, -0.27], [-0.4, -0.27], [0.4, -0.27], [1.2, -0.27], [-1.2, 0.27], [0.4, 0.27]];
export const ISHAN_PLACE = PLACES[5]!;
// The table is in sight only from the rooms round it; phones draw it from closer in.
export const breakfastSeen = (feet: { x: number; z: number } | null, lite: boolean): boolean => feet !== null && Math.hypot(feet.x - TABLE.x, feet.z - TABLE.z) <= (lite ? 8 : 11);

export interface Breakfast {
  group: THREE.Group;
  dispose(): void;
}

// A crêpe folded in quarters: a wavy sector, one layer of it for each leaf of the fold.
function crepe(lite: boolean, layer: number): THREE.BufferGeometry {
  const geometry = new THREE.RingGeometry(0.004, 0.14 - layer * 0.006, lite ? 8 : 16, lite ? 3 : 6, 0, Math.PI * 0.55);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    const y = at.getY(i);
    const r = Math.hypot(x, y);
    at.setZ(i, 0.006 * Math.sin(x * 70 + layer * 2) * Math.sin(y * 55) + 0.01 * (r / 0.14) ** 3);
  }
  geometry.translate(-0.06, -0.055, 0);
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

const lathe = (profile: readonly (readonly [number, number])[], sides: number) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);

export function createBreakfast(lite: boolean): Breakfast {
  const group = new THREE.Group();
  group.name = 'breakfast';
  const kit = new Kit(lite);
  const sides = lite ? 10 : 18;
  const material = (name: string, look: THREE.MeshStandardMaterialParameters) => {
    const made = new THREE.MeshStandardMaterial(look);
    made.name = name;
    made.userData.noShadow = true;
    return made;
  };
  const dough = painted(128, 17, (c, s, r) => {
    c.fillStyle = '#dc9c46';
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 150; i++) {
      c.fillStyle = r() < 0.7 ? 'rgba(130, 62, 14, 0.45)' : 'rgba(250, 220, 150, 0.45)';
      c.beginPath();
      c.arc(r() * s, r() * s, 1 + r() * 6, 0, Math.PI * 2);
      c.fill();
    }
  });
  const label = painted(128, 18, (c, s) => {
    c.fillStyle = '#f3e7cc';
    c.fillRect(0, 0, s, s);
    c.fillStyle = '#5a3418';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '700 30px Georgia, serif';
    // Twice round, so that one is seen from any side.
    for (const x of [s * 0.25, s * 0.75]) {
      c.fillText('choco', x, s * 0.4, s * 0.42);
      c.fillText('maison', x, s * 0.66, s * 0.42);
    }
  });
  const m = {
    china: material('china', { color: 0xf3efe6, roughness: 0.25, side: THREE.DoubleSide }),
    rim: material('rim', { color: 0x2a55ac, roughness: 0.3 }),
    crepe: material('crepe', { color: dough ? 0xffffff : 0xdc9c46, map: dough, roughness: 0.7, side: THREE.DoubleSide }),
    chocolate: material('chocolate', { color: 0x3b1d0e, roughness: 0.3 }),
    label: material('label', { color: label ? 0xffffff : 0xf3e7cc, map: label, roughness: 0.6 }),
    lid: material('lid', { color: 0x2f6b4f, roughness: 0.4, metalness: 0.3 }),
    silver: material('silver', { color: 0xd6dade, roughness: 0.22, metalness: 0.8 }),
    tea: material('tea', { color: 0xc98a22, roughness: 0.15, transparent: true, opacity: 0.85 }),
    mint: material('mint', { color: 0x3f7d33, roughness: 0.8, side: THREE.DoubleSide }),
  };
  const plate = (x: number, z: number, r: number) => {
    kit.add(m.china, lathe([[0, 0.004], [r * 0.72, 0.004], [r, 0.022], [r * 1.02, 0.024]], sides), x, 0, z);
    kit.add(m.rim, new THREE.TorusGeometry(r * 0.93, 0.004, 4, sides).rotateX(Math.PI / 2), x, 0.019, z);
  };
  const glass = (x: number, z: number) => {
    kit.add(m.tea, new THREE.CylinderGeometry(0.026, 0.02, 0.07, sides), x, 0.038, z);
    kit.add(m.silver, new THREE.TorusGeometry(0.028, 0.0025, 4, sides).rotateX(Math.PI / 2), x, 0.093, z);
    kit.add(m.mint, new THREE.CircleGeometry(0.018, 5).rotateX(-1.3), x, 0.076, z);
  };
  kit.with(TABLE.x, TABLE.y, TABLE.z, 0, () => {
    PLACES.forEach(([x, z], i) => {
      glass(x + 0.21, z * 0.55);
      if (i === PLACES.length - 1) return;
      plate(x, z, 0.155);
      const turn = i * 1.9;
      for (let layer = 0; layer < 3; layer++) kit.add(m.crepe, crepe(lite, layer), x, 0.026 + layer * 0.008, z, new THREE.Euler(0, turn + layer * 0.05, 0));
      // A zigzag of chocolate over the top.
      kit.with(x, 0.054, z, turn, () => {
        for (let k = 0; k < 4; k++) kit.rod(m.chocolate, 0.004, [-0.05 + k * 0.028, 0, 0.03], [-0.035 + k * 0.028, 0, -0.04]);
      });
    });
    // The jar, open, its spread showing and its lid beside it.
    kit.add(m.chocolate, lathe([[0, 0.002], [0.047, 0.002], [0.05, 0.016], [0.05, 0.1], [0.04, 0.118], [0.04, 0.128], [0, 0.122]], sides), 0.82, 0, 0.02);
    kit.add(m.label, new THREE.CylinderGeometry(0.0515, 0.0515, 0.058, sides, 1, true), 0.82, 0.06, 0.02);
    kit.cyl(m.lid, 0.043, 0.043, 0.018, 0.94, 0, 0.09, sides);
    kit.rod(m.silver, 0.005, [0.82, 0.1, 0.02], [0.9, 0.2, -0.02]);
    // A second pot of glasses on a silver tray, for those who want more tea.
    kit.cyl(m.silver, 0.19, 0.18, 0.012, -0.78, 0, 0, sides + 6);
    for (const [x, z] of [[-0.66, 0.08], [-0.65, -0.07]] as const) glass(x, z);
  });
  const laid = new THREE.Group();
  kit.flush(laid);
  group.add(laid);
  const merged = mergeStatic(group, [laid]);
  const served = new THREE.Group();
  group.add(served);
  const place = (name: WednesdayModel, x: number, y: number, z: number, yaw: number) => {
    const model = hasModel(`wed.${name}`) ? instantiate(`wed.${name}`) : null;
    if (!model) return;
    const root = fitted(model, {}, yaw);
    root.position.set(TABLE.x + x, TABLE.y + y, TABLE.z + z);
    served.add(root);
  };
  place('teapot', -0.82, 0.012, -0.02, 2.2);
  place('tea-tray', 0, 0, 0, Math.PI / 2);
  place('pizza', ISHAN_PLACE[0], 0, ISHAN_PLACE[1], 0.4);
  // The teapot and the tray go on one sheet of pictures, so that they are drawn together.
  atlasPictures([served], lite ? 256 : 512);
  merged.push(...mergeStatic(group, [served]));
  return {
    group,
    dispose() {
      group.traverse((object) => {
        if (object instanceof THREE.Mesh && object.name.startsWith('villa-')) object.geometry.dispose();
      });
      for (const mesh of merged) mesh.geometry.dispose();
      for (const made of Object.values(m)) made.dispose();
      dough?.dispose();
      label?.dispose();
    },
  };
}
