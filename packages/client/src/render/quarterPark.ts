import type { QuarterSolid } from '@lodgy/shared';
import * as THREE from 'three';
import type { QuarterBuild } from './quarterBuildings';
import { NEAR, FAR } from './quarterKit';
import { seeded } from './soukDressing';

// Park furniture, drawn to the box the layout gives it. The layout has none of these yet; a key added there appears drawn.
export const FURNITURE = ['quarter.bench', 'quarter.hedge', 'quarter.kiosk'] as const;

export function furniture(build: QuarterBuild, s: Omit<QuarterSolid, 'key'> & { key: string }, i: number): void {
  const { kit } = build;
  const [x0, x1, z0, z1, y] = [s.x - s.w / 2, s.x + s.w / 2, s.z - s.d / 2, s.z + s.d / 2, s.floor];
  const random = seeded(1700 + i);
  const long = s.w >= s.d;
  kit.tagged('solid', `furniture-${i}`, () => {
    if (s.key === 'quarter.bench') {
      for (const t of [0.08, 0.92]) {
        const [cx, cz] = long ? [x0 + s.w * t, s.z] : [s.x, z0 + s.d * t];
        kit.box('metal', cx - 0.05, cx + 0.05, y - 0.05, y + s.h * 0.5, cz - 0.05, cz + 0.05, 0x24221f);
      }
      for (let k = 0; k < 3; k++) {
        const [a, b] = [k / 3 + 0.02, (k + 1) / 3 - 0.02];
        if (long) kit.box('wood', x0, x1, y + s.h * 0.5, y + s.h * 0.56, z0 + s.d * a, z0 + s.d * b, 0x8a5a30);
        else kit.box('wood', x0 + s.w * a, x0 + s.w * b, y + s.h * 0.5, y + s.h * 0.56, z0, z1, 0x8a5a30);
      }
      for (const [a, b] of [[0.64, 0.78], [0.84, 0.98]] as const) {
        if (long) kit.box('wood', x0, x1, y + s.h * a, y + s.h * b, z0, z0 + 0.07, 0x8a5a30);
        else kit.box('wood', x0, x0 + 0.07, y + s.h * a, y + s.h * b, z0, z1, 0x8a5a30);
      }
      return;
    }
    if (s.key === 'quarter.hedge') {
      kit.box('leaf', x0 + 0.08, x1 - 0.08, y - 0.05, y + s.h - 0.1, z0 + 0.08, z1 - 0.08, 0x2c5a2a, 'b');
      const cards = (level: number, count: number) => kit.detail(level, () => {
        for (let k = 0; k < count; k++) {
          const size = 0.2 + random() * 0.08;
          const c = new THREE.Vector3(x0 + size + random() * Math.max(0, s.w - size * 2), y + size + random() * Math.max(0, s.h - size * 2), z0 + size + random() * Math.max(0, s.d - size * 2));
          const turn = random() * Math.PI;
          const [sx, sz] = [Math.cos(turn) * size, Math.sin(turn) * size];
          kit.polygon('leaf', [c.clone().add(new THREE.Vector3(-sx, -size, -sz)), c.clone().add(new THREE.Vector3(sx, -size, sz)), c.clone().add(new THREE.Vector3(sx, size, sz)), c.clone().add(new THREE.Vector3(-sx, size, -sz))], [0x3f7a34, 0x5a8a3a, 0x2f6a2c][k % 3]!, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
      });
      cards(NEAR, Math.round(s.w * s.d * 22));
      cards(FAR, Math.round(s.w * s.d * 4));
      return;
    }
    // A tea kiosk: tiled counter, lit hatches all round and a green roof with a brass knob.
    kit.box('tile', x0 + 0.15, x1 - 0.15, y - 0.05, y + 1.05, z0 + 0.15, z1 - 0.15, 0xffffff, 'b');
    kit.box('stone', x0, x1, y + 1.05, y + 1.14, z0, z1, 0xe8dcc4);
    for (const [px, pz] of [[x0 + 0.15, z0 + 0.15], [x1 - 0.15, z0 + 0.15], [x0 + 0.15, z1 - 0.15], [x1 - 0.15, z1 - 0.15]] as const) kit.box('wood', px - 0.07, px + 0.07, y + 1.14, y + s.h * 0.74, pz - 0.07, pz + 0.07, 0x6e4426);
    kit.box('glow', s.x - s.w * 0.22, s.x + s.w * 0.22, y + 1.14, y + s.h * 0.7, s.z - s.d * 0.22, s.z + s.d * 0.22, 0xf0b050, 'b');
    kit.box('wood', x0, x1, y + s.h * 0.72, y + s.h * 0.78, z0, z1, 0x2f6b52);
    const roof = new THREE.ConeGeometry((Math.min(s.w, s.d) / 2) * Math.SQRT2, s.h * 0.18, 4, 1, true).rotateY(Math.PI / 4);
    kit.add('tile', roof, 0x2f9a70, new THREE.Matrix4().setPosition(s.x, y + s.h * 0.87, s.z));
    roof.dispose();
    kit.add('metal', new THREE.SphereGeometry(0.1, 6, 4), 0xd8b25a, new THREE.Matrix4().setPosition(s.x, y + s.h - 0.1, s.z));
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) build.halos.push({ x: s.x + (dx * s.w) / 2, y: y + s.h * 0.68, z: s.z + (dz * s.d) / 2, size: 1.2, colour: 0xffb860 });
    build.glows.push({ x: s.x, z: s.z, radius: 11, colour: [1, 0.7, 0.4], strength: 1.3 });
  });
}
