import { SOUK_ISLANDS, SOUK_SHOP, SOUK_SOLIDS, SOUK_STALLS, type SoukSolid, type SoukStall } from '@lodgy/shared';
import * as THREE from 'three';
import { basketHeap, conicalBasket, wovenPlate } from './soukCraft';
import { hash, seeded, soukOpen, walkHeight } from './soukDressing';
import { draped } from './soukStreet';
import { drawIsland } from './soukIsles';
import { DYES, LEATHER, SPICES, jar, lantern, pick, pouffe, roll, spiceCone, teaTray, type Souk } from './soukGoods';

// What stands on each solid box of the shared layout, drawn about its middle on the floor, x by w, z by d.
type Draw = (souk: Souk, solid: SoukSolid, random: () => number) => void;

const across = (from: number, to: number, pitch: number, make: (x: number, i: number) => void) => {
  const n = Math.max(1, Math.floor((to - from) / pitch));
  for (let i = 0; i < n; i++) make(from + ((i + 0.5) * (to - from)) / n, i);
};

// A top at `high` on four turned legs, with rails.
function table(souk: Souk, w: number, d: number, high: number, wood: number): void {
  const { kit } = souk;
  kit.box('wood', wood, w, 0.06, d, 0, high - 0.06, 0, 0.02);
  for (const x of [-w / 2 + 0.07, w / 2 - 0.07]) {
    for (const z of [-d / 2 + 0.07, d / 2 - 0.07]) kit.turned('wood', wood, [[0.05, 0], [0.03, high * 0.2], [0.055, high * 0.45], [0.032, high * 0.7], [0.048, high - 0.05]], x, 0, z, 8);
  }
  for (const z of [-d / 2 + 0.07, d / 2 - 0.07]) kit.box('wood', wood, w - 0.14, 0.07, 0.035, 0, high - 0.14, z);
  for (const x of [-w / 2 + 0.07, w / 2 - 0.07]) kit.box('wood', wood, 0.035, 0.07, d - 0.14, x, high - 0.14, 0);
}

// A box of boards with a carpet hung at its front (-z) and its top at 0.74.
function counter(souk: Souk, w: number, d: number, random: () => number): void {
  const { kit } = souk;
  kit.box('wood', 0x7a4c2a, w - 0.06, 0.7, d - 0.08, 0, -0.04, 0.02, 0.02);
  kit.box('wood', 0xa8743f, w, 0.06, d, 0, 0.68, 0, 0.02);
  kit.softly(() => kit.add('art', new THREE.PlaneGeometry(w - 0.14, 0.62), 0xffffff, 0, 0.35, -d / 2 + 0.012, new THREE.Euler(0, Math.PI, 0), `rug${Math.floor(random() * 8)}`));
  for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) kit.box('wood', 0x5a3820, 0.06, 0.72, 0.06, x, -0.03, -d / 2 + 0.03);
}

// Two posts and a striped canvas over a stall.
function canopy(souk: Souk, w: number, d: number, random: () => number): void {
  const { kit } = souk;
  const colour = pick(DYES, random);
  for (const x of [-w / 2 + 0.04, w / 2 - 0.04]) kit.cylinder('wood', 0x6f4a2c, 0.03, 0.035, 2.66, x, 0, d / 2 - 0.05, 6);
  kit.softly(() => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      kit.add('plain', new THREE.PlaneGeometry(w / n, 1.25), i % 2 ? 0xf0e0b8 : colour, x, 2.52, -0.1, new THREE.Euler(Math.PI / 2 - 0.22, 0, 0));
      kit.add('fabric', new THREE.CircleGeometry(w / n / 2, 6, Math.PI, Math.PI), i % 2 ? 0xf0e0b8 : colour, x, 2.385, -0.71, new THREE.Euler(0, Math.PI, 0));
    }
  });
}

const SNEAKERS = [0xffffff, 0xffffff, 0x9ab8ff, 0xffd060, 0x90e0a0, 0xc0c0c0] as const;

const STALL_GOODS: Record<SoukStall['kind'], (souk: Souk, w: number, d: number, random: () => number) => void> = {
  spices(souk, w, d, random) {
    across(-w / 2 + 0.06, w / 2 - 0.06, 0.34, (x, i) => {
      spiceCone(souk, x, 0.74, -d * 0.2, 0.135, SPICES[(i * 3 + Math.floor(random() * 3)) % SPICES.length]!);
      spiceCone(souk, x + 0.02, 0.74, d * 0.18, 0.12, SPICES[(i * 3 + 5) % SPICES.length]!);
    });
  },
  bags(souk, w, d, random) {
    across(-w / 2 + 0.05, w / 2 - 0.05, 0.5, (x) => souk.put('satchel', x, 0.74, 0.05, Math.PI + random() * 0.4 - 0.2, { tint: pick(LEATHER, random) }));
    across(-w / 2 + 0.1, w / 2 - 0.1, 0.42, (x) => souk.put('shoulder-bag', x, 0.74, d * 0.32, Math.PI, { scale: 0.45, tint: pick(LEATHER, random) }));
  },
  slippers(souk, w, d, random) {
    for (const [z, lift] of [[-0.24, 0], [0.02, 0.08], [0.27, 0.17]] as const) {
      if (lift > 0) souk.kit.box('wood', 0x8a5a34, w - 0.1, lift, 0.24, 0, 0.74, z);
      across(-w / 2 + 0.05, w / 2 - 0.05, 0.15, (x) => souk.put('babouche', x, 0.74 + lift, z, Math.PI / 2 + random() * 0.2 - 0.1, { tint: pick([...DYES, 0xffffff], random) }));
    }
  },
  lanterns(souk, w, d, random) {
    across(-w / 2 + 0.05, w / 2 - 0.05, 0.3, (x, i) => {
      lantern(souk, x, 1.1 + random() * 0.14, -d * 0.18, 0.36 + random() * 0.06, i, Math.floor(random() * 9));
      lantern(souk, x + 0.12, 1.34 + random() * 0.2, d * 0.22, 0.5, i + 2, Math.floor(random() * 9));
      souk.kit.box('wood', 0x5a3820, 0.22, 0.12, 0.2, x + 0.12, 0.74, d * 0.22);
    });
    across(-w / 2, w / 2, 0.36, (x, i) => {
      const y = 2.3 - random() * 0.12;
      lantern(souk, x, y, -d * 0.42, 0.24, i + 1, Math.floor(random() * 9));
      souk.kit.rod('metal', 0x3a2e24, [x, y, -d * 0.42], [x, 2.5, -d * 0.42], 0.006);
    });
  },
  clothes(souk, w, d, random) {
    for (const z of [-0.25, 0, 0.25]) across(-w / 2 + 0.05, w / 2 - 0.05, 0.45, (x) => souk.kit.box('fabric', pick(DYES, random), 0.4, 0.05 + random() * 0.1, 0.22, x, 0.74, z, 0.02));
  },
  sneakers(souk, w, d, random) {
    for (const [z, lift] of [[-0.2, 0], [0.2, 0.2]] as const) {
      if (lift > 0) souk.kit.box('plain', 0x2a2a30, w - 0.08, lift, 0.34, 0, 0.74, z);
      across(-w / 2 + 0.03, w / 2 - 0.03, 0.36, (x) => souk.put('sneaker', x, 0.74 + lift, z, Math.PI + random() * 0.5 - 0.25, { tint: pick(SNEAKERS, random) }));
    }
    souk.kit.add('art', new THREE.PlaneGeometry(1.2, 0.3), 0xffffff, 0, 2.2, d / 2 - 0.08, new THREE.Euler(0, Math.PI, 0), 'sign5');
  },
  watches(souk, w, d, random) {
    const { kit } = souk;
    kit.lay('fabric', 0x17244a, w - 0.08, d - 0.08, 0, 0.745, 0);
    across(-w / 2 + 0.08, w / 2 - 0.08, 0.1, (x) => {
      for (const z of [-0.24, 0.02]) souk.put('watch', x, 0.75, z, Math.PI + random() * 0.1, { scale: 0.85 });
    });
    across(-w / 2 + 0.1, w / 2 - 0.1, 0.4, (x) => souk.put('jewel-bust', x, 0.75, d * 0.3, Math.PI, { scale: 0.68, tint: 0x2a2a2a }));
    // The glass case.
    kit.add('glass', new THREE.BoxGeometry(w - 0.05, 0.3, d * 0.66), 0xdff4ff, 0, 0.9, -d * 0.14);
    for (const x of [-w / 2 + 0.03, 0, w / 2 - 0.03]) kit.rod('metal', 0xd9ae58, [x, 1.05, -d * 0.47], [x, 1.05, d * 0.19], 0.012);
    for (const z of [-d * 0.47, d * 0.19]) kit.rod('metal', 0xd9ae58, [-w / 2 + 0.03, 1.05, z], [w / 2 - 0.03, 1.05, z], 0.012);
  },
  perfume(souk, w, d, random) {
    for (const [z, lift] of [[-0.25, 0], [0, 0.1], [0.25, 0.22]] as const) {
      if (lift > 0) souk.kit.box('glass', 0xc8f0ff, w - 0.1, lift, 0.2, 0, 0.74, z);
      across(-w / 2 + 0.05, w / 2 - 0.05, 0.14, (x) => souk.put('perfume', x, 0.74 + lift, z, random() * 6.28, { scale: 0.8 + random() * 0.3, tint: pick([0xffffff, 0xffc0d0, 0xffe0a0, 0xc0d0ff, 0xd0ffc0], random) }));
    }
  },
};

const sacks: Draw = (souk, solid, random) => {
  const { kit } = souk;
  kit.box('fabric', 0xa9844f, solid.w - 0.02, 0.06, solid.d - 0.02, 0, -0.02, 0, 0.02);
  for (const [i, [x, z]] of ([[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]] as const).entries()) {
    souk.put('sack', x, 0.04, z, (Math.round(random() * 2) - 1) * 0.3 + (i % 2) * Math.PI, { scale: 1.2, tint: i % 2 ? 0xffffff : 0xe0c8a0 });
    kit.turned('plain', SPICES[(i * 3 + Math.abs(Math.round(solid.x))) % SPICES.length]!, [[0.2, 0], [0.16, 0.07], [0.07, 0.15], [0.01, 0.2]], x, 0.7, z, 10);
  }
  spiceCone(souk, 0, 0.06, 0, 0.2, pick(SPICES, random));
  wovenPlate(souk, 0, 0.3, 0.02, 0.17, pick(DYES, random), 0.09);
};

const SOLIDS: Record<string, Draw> = {
  'souk.fountain'(souk, solid) {
    const { kit } = souk;
    const half = solid.w / 2;
    for (const side of [0, 1, 2, 3]) {
      kit.with(0, 0, 0, (side * Math.PI) / 2, () => {
        kit.box('stone', 0xd9b890, solid.w - 0.3, 0.7, 0.3, -0.15, -0.02, half - 0.15, 0.06);
        for (let i = 0; i < 9; i++) kit.panel('art', 0xffffff, 0.24, 0.44, -half + 0.3 + i * 0.228, 0.08, half + 0.004, `zellige${i % 2 ? 0 : 3}`);
      });
    }
    kit.lay('art', 0xffffff, solid.w - 0.5, solid.d - 0.5, 0, 0.3, 0, 'zellige1');
    kit.lay('puddle', 0x5ab8c8, solid.w - 0.5, solid.d - 0.5, 0, 0.55, 0);
    kit.turned('stone', 0xead2ac, [[0.34, 0.3], [0.18, 0.5], [0.12, 0.85], [0.5, 1.02], [0.54, 1.12], [0.44, 1.1], [0.08, 1.05], [0.08, 1.3], [0.16, 1.38], [0.01, 1.52]], 0, 0, 0, 18);
    kit.lay('puddle', 0x8ad8e8, 0.84, 0.84, 0, 1.085, 0);
    kit.softly(() => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        kit.rod('glass', 0xdff8ff, [Math.cos(a) * 0.5, 1.1, Math.sin(a) * 0.5], [Math.cos(a) * 0.72, 0.56, Math.sin(a) * 0.72], 0.014);
      }
    });
  },
  'souk.atm'(souk, solid) {
    const { kit } = souk;
    kit.box('plaster', 0xc9704c, solid.w, solid.h - 0.16, solid.d - 0.1, 0, -0.02, 0.05, 0.05);
    kit.box('plaster', 0xf1d2a8, solid.w + 0.08, 0.16, solid.d + 0.04, 0, solid.h - 0.18, 0, 0.05);
    kit.box('stone', 0xc9ad8c, solid.w, 0.18, solid.d, 0, -0.02, 0, 0.02);
    // Its face is to the north, where one comes from.
    souk.put('atm', 0, 0, -solid.d / 2 + 0.16, Math.PI, { scale: 0.76 });
    kit.add('art', new THREE.PlaneGeometry(0.86, 0.22), 0xffffff, 0, 1.71, -solid.d / 2 - 0.005, new THREE.Euler(0, Math.PI, 0), 'sign9');
    kit.box('glow', 0x8fe0c0, 0.7, 0.03, 0.03, 0, 1.54, -solid.d / 2 + 0.02);
  },
  'souk.planter'(souk, solid) {
    const { kit } = souk;
    kit.box('stone', 0xb8603f, solid.w, solid.h, solid.d, 0, -0.02, 0, 0.1);
    for (const side of [0, 1, 2, 3]) kit.with(0, 0, 0, (side * Math.PI) / 2, () => kit.panel('art', 0xffffff, solid.w - 0.24, 0.42, 0, 0.18, solid.d / 2 + 0.004, 'zellige2'));
    kit.softly(() => souk.put('palm', 0, solid.h - 0.1, 0, solid.x, { scale: 0.52 }));
  },
  'souk.carpetRolls'(souk, solid, random) {
    const { kit } = souk;
    const r = 0.195;
    for (const [x, y] of [[-0.2, 0], [0.2, 0], [-0.2, 0.34], [0.2, 0.34], [0, 0.68]] as const) {
      const tile = `rug${Math.floor(random() * 8)}`;
      kit.add('art', new THREE.CylinderGeometry(r, r, solid.d - 0.04, 12, 1, true), 0xffffff, x, y + r, random() * 0.03, new THREE.Euler(Math.PI / 2, 0, 0), tile);
      for (const end of [-1, 1]) {
        const z = end * (solid.d / 2 - 0.022);
        kit.add('fabric', new THREE.CircleGeometry(r, 12), 0xd9c29a, x, y + r, z, new THREE.Euler(0, end < 0 ? Math.PI : 0, 0));
        kit.add('fabric', new THREE.RingGeometry(r * 0.45, r * 0.62, 12), 0x8f2a20, x, y + r, z + end * 0.004, new THREE.Euler(0, end < 0 ? Math.PI : 0, 0));
      }
    }
  },
  'souk.poufs'(souk, solid, random) {
    for (const z of [-0.4, 0.4]) pouffe(souk, 0, 0, z, solid.w / 2, 0.44, pick(DYES, random));
    pouffe(souk, 0, 0.43, 0, 0.32, 0.36, 0xa8602c);
  },
  'souk.hides'(souk, solid, random) {
    const { kit } = souk;
    // Folded skins under a rack hung with more.
    for (let i = 0; i < 5; i++) kit.box('fabric', [0xb0743f, 0x8a5a34, 0xd9a86a][i % 3]!, solid.w - 0.02 - (i % 2) * 0.05, 0.085, solid.d - 0.02 - random() * 0.08, 0, i * 0.08, 0, 0.03);
    for (const z of [-solid.d / 2 + 0.05, solid.d / 2 - 0.05]) kit.cylinder('wood', 0x6f4426, 0.03, 0.035, solid.h, 0, 0, z, 6);
    kit.rod('wood', 0x6f4426, [0, solid.h - 0.03, -solid.d / 2], [0, solid.h - 0.03, solid.d / 2], 0.03);
    for (const [side, z] of [[1, -0.45], [-1, 0.02], [1, 0.47], [-1, -0.4], [1, 0.05], [-1, 0.45]] as const) {
      kit.add('art', new THREE.PlaneGeometry(0.62, 0.95), pick([0xffffff, 0xe8d0b0], random), side * 0.17, solid.h - 0.48, z, new THREE.Euler(0, (side * Math.PI) / 2, 0, 'YXZ'), `hide${Math.abs(Math.round(z * 10)) % 2}`);
    }
  },
  'souk.lanternStand'(souk, solid, random) {
    table(souk, solid.w, solid.d, 0.72, 0x6f4426);
    for (const z of [-0.2, 0.2]) {
      across(-solid.w / 2 + 0.05, solid.w / 2 - 0.05, 0.3, (x, i) => {
        const size = z > 0 ? 0.56 + random() * 0.3 : 0.34 + random() * 0.14;
        lantern(souk, x + (z > 0 ? 0.04 : -0.02), 0.74 + size, z, size, i + Math.round(random() * 3), Math.floor(random() * 9));
      });
    }
    across(-solid.w / 2 + 0.1, solid.w / 2 - 0.1, 0.45, (x, i) => lantern(souk, x, 0.58, 0, 0.56, i, Math.floor(random() * 9)));
  },
  'souk.shoeRack'(souk, solid, random) {
    const { kit } = souk;
    const { w, h, d } = solid;
    kit.box('wood', 0x6f4426, 0.05, h, d, -w / 2 + 0.025, -0.02, 0);
    for (const z of [-d / 2 + 0.03, 0, d / 2 - 0.03]) kit.box('wood', 0x6f4426, w, h, 0.05, 0, -0.02, z);
    kit.box('wood', 0x8a5a34, w, 0.05, d, 0, h - 0.06, 0);
    for (let y = 0.12; y < h - 0.3; y += 0.34) {
      kit.box('wood', 0xa8743f, w - 0.04, 0.035, d, 0.02, y, 0);
      const shoe = (z: number) => {
        if (random() < 0.62) souk.put('sneaker', 0.12, y + 0.035, z, Math.PI / 2 + random() * 0.4 - 0.2, { scale: 0.82, tint: pick(SNEAKERS, random) });
        else for (const dz of [-0.065, 0.065]) souk.put('babouche', 0.14, y + 0.035, z + dz, random() * 0.2, { tint: pick(DYES, random) });
      };
      across(-d / 2 + 0.06, -0.06, 0.29, shoe);
      across(0.06, d / 2 - 0.06, 0.29, shoe);
    }
  },
  'souk.spiceSacks': sacks,
  'souk.crates'(souk, solid, random) {
    const { kit } = souk;
    const crate = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number) =>
      kit.with(x, y, z, yaw, () => {
        for (const cx of [-w / 2 + 0.025, w / 2 - 0.025]) for (const cz of [-d / 2 + 0.025, d / 2 - 0.025]) kit.box('wood', 0x7a5030, 0.05, h, 0.05, cx, 0, cz);
        for (let k = 0; k < 3; k++) {
          const at = 0.02 + (k * (h - 0.1)) / 2;
          for (const cz of [-d / 2 + 0.008, d / 2 - 0.008]) kit.box('wood', pick([0xc09058, 0xa87a48], random), w, 0.09, 0.016, 0, at, cz);
          for (const cx of [-w / 2 + 0.008, w / 2 - 0.008]) kit.box('wood', pick([0xc09058, 0xa87a48], random), 0.016, 0.09, d, cx, at, 0);
        }
        kit.box('wood', 0x8a6038, w - 0.04, 0.02, d - 0.04, 0, 0, 0);
      });
    for (const z of [-0.4, 0.4]) crate(0, 0, z, solid.w, 0.62, 0.79, 0);
    crate(0, 0.62, -0.05, 0.66, 0.52, 0.72, 0.18);
    for (const z of [0.25, 0.55]) for (const x of [-0.2, 0.05, 0.25]) kit.add('plain', new THREE.SphereGeometry(0.1, 8, 6), pick([0xf0901a, 0xc0301c, 0x8aa030], random), x, 0.62, z);
    souk.put('cat-asleep', 0, 1.14, -0.05, 0.5, { scale: 0.9 });
  },
  'souk.brass'(souk, solid, random) {
    table(souk, solid.w, solid.d, 0.55, 0x5a3820);
    souk.kit.softly(() => souk.kit.add('art', new THREE.PlaneGeometry(solid.d - 0.1, 0.4), 0xffffff, -solid.w / 2 - 0.004, 0.33, 0, new THREE.Euler(0, -Math.PI / 2, 0), 'rug2'));
    for (const z of [-0.48, 0, 0.5]) {
      souk.put('copper-pot', -0.2, 0.55, z, random() * 6.28, { scale: 1.2, tint: 0xffd890 });
      souk.put('coffee-pot', 0.18, 0.55, z + 0.18, random() * 6.28, { scale: 1.25 });
      souk.kit.turned('metal', 0xe0b860, [[0.01, 0], [0.2, 0], [0.22, 0.03]], 0.12, 0.55, z - 0.1, 14);
      jar(souk, 0.12, 0.57, z - 0.1, 0.24, 0xd9ae58, 'metal');
    }
    across(-solid.d / 2 + 0.1, solid.d / 2 - 0.1, 0.5, (z) => jar(souk, 0, 0, z, 0.42, 0xb8863c, 'metal'));
  },
  'tailor.counter'(souk, solid, random) {
    const { kit } = souk;
    const { w, d } = solid;
    kit.box('wood', 0x7a4c2a, w - 0.08, 0.86, d - 0.1, 0, -0.04, 0.02, 0.02);
    kit.box('wood', 0xb8824a, w, 0.07, d, 0, 0.82, 0, 0.02);
    across(-w / 2 + 0.08, w / 2 - 0.08, 0.7, (x, i) => kit.panel('art', 0xffffff, 0.56, 0.6, x, 0.12, d / 2 - 0.02, `door${i % 4}`));
    // The work on the table: a length of cloth, its bolt, the shears, the tape and the machine.
    kit.softly(() => kit.lay('art', 0xffffff, 1.4, d - 0.2, -0.35, 0.893, 0, 'cloth'));
    roll(souk, -1.12, 0.89, -0.05, d - 0.25, 0.09, DYES[0]!, 'z');
    for (const turn of [-0.35, 0.35]) kit.box('metal', 0xc9ced3, 0.3, 0.012, 0.035, 0.02, 0.897, 0.22, 0, new THREE.Euler(0, turn, 0));
    kit.lay('plain', 0xf0d040, 0.035, 0.7, -0.45, 0.899, 0.05, undefined, 1.1);
    souk.put('sewing-machine', 0.95, 0.89, -0.05, 0);
    for (let i = 0; i < 4; i++) kit.cylinder('plain', pick(DYES, random), 0.028, 0.028, 0.09, 0.42 + i * 0.08, 0.89, -0.3, 8);
  },
  'tailor.cloths'(souk, solid, random) {
    const { kit } = souk;
    const { w, h, d } = solid;
    kit.box('wood', 0x5a3820, w, h, 0.04, 0, -0.02, -d / 2 + 0.02);
    for (let i = 0; i <= 4; i++) kit.box('wood', 0x8a5a34, 0.05, h, d, -w / 2 + 0.025 + (i * (w - 0.05)) / 4, -0.02, 0);
    for (let y = 0; y < h; y += (h - 0.04) / 4) kit.box('wood', 0x8a5a34, w, 0.04, d, 0, y, 0);
    for (let column = 0; column < 4; column++) {
      const x = -w / 2 + ((column + 0.5) * w) / 4;
      for (let level = 0; level < 4; level++) {
        const y = 0.04 + (level * (h - 0.04)) / 4;
        for (let k = 0; k < 5; k++) roll(souk, x - 0.22 + (k % 3) * 0.22 + (k > 2 ? 0.11 : 0), y + (k > 2 ? 0.17 : 0), 0.02, d - 0.1 - random() * 0.08, 0.095, pick(DYES, random), 'z');
      }
    }
    across(-w / 2 + 0.1, w / 2 - 0.1, 0.5, (x) => jar(souk, x, h - 0.02, 0, 0.3, pick(DYES, random)));
  },
  'tailor.mannequin'(souk, solid, random) {
    const { kit } = souk;
    kit.turned('wood', 0x7a4c2a, [[0.01, 0], [0.31, 0], [0.32, 0.1], [0.27, 0.14], [0.01, 0.15]], 0, 0, 0, 16);
    kit.box('wood', 0x6f4426, solid.w, 0.06, solid.d, 0, -0.02, 0, 0.02);
    const second = solid.x > 27;
    souk.put(second ? 'dress-form' : 'mannequin', 0, 0.14, 0, 0, { tint: second ? 0xf0e0c0 : 0xffffff });
    // A jacket pinned on it.
    const colour = second ? 0x1f5a6a : 0x8f2a20;
    kit.softly(() => {
      for (const side of [-1, 1]) {
        kit.add('fabric', new THREE.CylinderGeometry(0.19, 0.21, 0.5, 10, 1, true, side * 0.35 - (side < 0 ? 2.4 : 0), 2.4), colour, 0, 1.27, 0);
        kit.add('fabric', new THREE.CylinderGeometry(0.05, 0.035, 0.55, 7, 1, true), colour, side * 0.22, 1.22, 0, new THREE.Euler(0, 0, side * 0.14));
      }
    });
    for (let i = 0; i < 3; i++) kit.add('metal', new THREE.SphereGeometry(0.014, 6, 4), 0xd9ae58, 0.03, 1.1 + i * 0.13 + random() * 0.01, 0.215);
  },
  'tailor.couch'(souk, solid) {
    const { kit } = souk;
    const { w, d } = solid;
    kit.box('wood', 0x6f4426, w, 0.24, d, 0, -0.02, 0, 0.03);
    for (let i = 0; i < 3; i++) kit.box('fabric', 0x9a2f26, w / 3 - 0.02, 0.2, d - 0.06, -w / 3 + (i * w) / 3, 0.22, -0.02, 0.07);
    kit.box('fabric', 0x7a241e, w, 0.46, 0.22, 0, 0.4, d / 2 - 0.11, 0.09);
    for (const x of [-w / 2 + 0.13, w / 2 - 0.13]) kit.cylinder('fabric', 0x22558c, 0.13, 0.13, d - 0.08, x, 0.43, -0.02, 12, new THREE.Euler(Math.PI / 2, 0, 0));
    for (let i = 0; i < 5; i++) kit.add('art', new THREE.BoxGeometry(0.4, 0.38, 0.12), 0xffffff, -0.9 + i * 0.45, 0.62, d / 2 - 0.28, new THREE.Euler(0.2, 0, (i % 2 ? 1 : -1) * 0.12), `rug${(i * 3 + 1) % 8}`);
    kit.softly(() => kit.add('art', new THREE.PlaneGeometry(w, 0.3), 0xffffff, 0, 0.15, -d / 2 - 0.006, new THREE.Euler(0, Math.PI, 0), 'rug3'));
  },
  'tailor.lowTable'(souk, solid, random) {
    table(souk, solid.w, solid.d, solid.h, 0x6f4426);
    souk.kit.add('art', new THREE.PlaneGeometry(solid.w - 0.1, 0.16), 0xffffff, 0, solid.h - 0.14, -solid.d / 2 + 0.04, new THREE.Euler(0, Math.PI, 0), 'arch');
    souk.kit.box('wood', 0x8a5a34, solid.w - 0.2, 0.03, solid.d - 0.2, 0, 0.14, 0);
    teaTray(souk, -0.22, solid.h, 0, random);
    for (let i = 0; i < 3; i++) souk.kit.box('plain', [0x22558c, 0xc98a2c, 0x1f7a70][i]!, 0.24, 0.028, 0.17, 0.3, solid.h + i * 0.028, 0.02, 0, new THREE.Euler(0, i * 0.2, 0));
  },
  'tailor.teaTable'(souk, solid, random) {
    table(souk, solid.w, solid.d, solid.h, 0x7a4c2a);
    souk.kit.softly(() => souk.kit.lay('art', 0xffffff, solid.w - 0.06, solid.d - 0.06, 0, solid.h + 0.004, 0, 'rug4'));
    teaTray(souk, -0.24, solid.h + 0.006, -0.08, random);
    souk.put('coffee-pot', 0.3, solid.h, 0.12, 2, { scale: 1.1 });
    souk.put('copper-pot', 0.36, solid.h, -0.22, 0.4);
    souk.kit.box('wood', 0x8a5a34, solid.w - 0.2, 0.04, solid.d - 0.2, 0, 0.18, 0);
    for (const x of [-0.3, 0.05, 0.35]) souk.put('pottery', x, 0.22, 0, random() * 6, { scale: 0.45 });
  },
  'tailor.laptopDesk'(souk, solid) {
    const { kit } = souk;
    table(souk, solid.w, solid.d, solid.h, 0x5a3820);
    souk.put('laptop', -0.3, solid.h, 0.02, Math.PI);
    kit.cylinder('metal', 0xd9ae58, 0.07, 0.09, 0.03, 0.5, solid.h, 0.15, 10);
    kit.rod('metal', 0xd9ae58, [0.5, solid.h, 0.15], [0.42, solid.h + 0.4, 0.05], 0.012);
    kit.turned('glow', 0xffd090, [[0.13, 0], [0.08, 0.11], [0.02, 0.13]], 0.4, solid.h + 0.32, 0.02, 12);
    kit.cylinder('plain', 0xf0ead8, 0.04, 0.035, 0.09, 0.14, solid.h, -0.16, 10);
    kit.lay('plain', 0xf2ecdc, 0.22, 0.3, 0.3, solid.h + 0.004, -0.05, undefined, 0.3);
    conicalBasket(souk, 0.45, 0, 0, 0.17, 0, DYES[1]!);
  },
};

export function drawSolid(souk: Souk, solid: SoukSolid): void {
  const random = seeded(hash(solid.x, solid.z));
  const stall = SOUK_STALLS.find((s) => s.x === solid.x && s.z === solid.z);
  if (stall) {
    souk.kit.with(solid.x, stall.floor, solid.z, stall.yaw, () => {
      counter(souk, stall.size.w, stall.size.d, random);
      STALL_GOODS[stall.kind](souk, stall.size.w, stall.size.d, random);
      canopy(souk, stall.size.w, stall.size.d, random);
      // The stalls of the square and by the entrance hang their canopy with baskets, hats and plates.
      if (stall.kind === 'spices' || solid.z > 24) basketHeap(souk, stall.size.w, stall.size.d, random);
    });
    return;
  }
  if (solid.key.startsWith('souk.isle.')) drawIsland(souk, solid, random);
  else souk.kit.with(solid.x, solid.floor, solid.z, 0, () => SOLIDS[solid.key]!(souk, solid, random));
}

export function buildThings(souk: Souk): void {
  for (const solid of SOUK_SOLIDS) drawSolid(souk, solid);
  shop(souk);
  basketCorners(souk);
  cats(souk);
}

const clear = (x: number, z: number, w: number, d: number): boolean => !SOUK_SOLIDS.some((s) => Math.abs(s.x - x) < (s.w + w) / 2 && Math.abs(s.z - z) < (s.d + d) / 2);

// The basket sellers by the entrance and on the square: mats on the paving with flat woven plates, too low to block.
function basketCorners(souk: Souk): void {
  const { kit } = souk;
  const random = seeded(3301);
  const mats = ([[-9.5, 25.2, 4.2, 1.6], [8.6, 25.2, 4.2, 1.6], [-33, -26.9, 3.6, 1.6], [-40.5, -16, 2.2, 2.6], [-42.6, -20.5, 1.6, 4], [-29.6, -23, 1.6, 4]] as const).filter(([x, z, w, d]) => clear(x, z, w, d));
  shoeSpreads(souk);
  bunting(souk);
  overflow(souk);
  for (const [x, z, w, d] of mats) {
    draped(souk, 'art', 0xffffff, x, z, w, d, 0.016, `mat${Math.floor(random() * 2)}`);
    for (let i = 0; i < w * d * 2.2; i++) {
      const px = x + (random() - 0.5) * (w - 0.5);
      const pz = z + (random() - 0.5) * (d - 0.5);
      kit.softly(() => wovenPlate(souk, px, walkHeight(px, pz) + 0.02 + (i % 3) * 0.004, pz, 0.13 + random() * 0.14, pick(DYES, random), 0.05));
    }
  }
}

// Wares spread flat on mats beside the islands, as far as the neighbouring goods allow.
function overflow(souk: Souk): void {
  const random = seeded(5150);
  for (const s of SOUK_ISLANDS) {
    if (s.key === 'souk.isle.lamp' || (s.x > 20 && s.z > -40)) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [w, d] = dx ? [0.62, s.d * 0.9] : [s.w * 0.9, 0.62];
      const x = s.x + dx * (s.w / 2 + 0.36);
      const z = s.z + dz * (s.d / 2 + 0.36);
      const open = [-1, 1].every((i) => [-1, 1].every((j) => soukOpen(x + (i * w) / 2, z + (j * d) / 2)));
      if (random() < 0.35 || !open || !clear(x, z, w, d)) continue;
      draped(souk, 'art', 0xffffff, x, z, w, d, 0.015, `mat${Math.floor(random() * 2)}`);
      souk.kit.softly(() => {
        for (let px = x - w / 2 + 0.17; px < x + w / 2 - 0.1; px += 0.31) {
          for (let pz = z - d / 2 + 0.17; pz < z + d / 2 - 0.1; pz += 0.31) wovenPlate(souk, px + (random() - 0.5) * 0.06, walkHeight(px, pz) + 0.022, pz + (random() - 0.5) * 0.06, 0.1 + random() * 0.07, pick(DYES, random), 0.045);
        }
      });
    }
  }
}

// The shoe corner's ground spreads: rows of slippers on mats, soft underfoot.
function shoeSpreads(souk: Souk): void {
  const { kit } = souk;
  const random = seeded(771);
  // Some against the walls, some out on the square where the goods leave room.
  const places: readonly (readonly [number, number, number, number])[] = [[34.5, -23.2, 4, 1.4], [44.5, -23.2, 4, 1.4], [46.6, -33, 1.4, 3], [36.5, -29.5, 2.2, 1.3], [41.5, -27, 2.2, 1.3], [37.5, -25, 1.8, 1.2], [40.5, -31.5, 1.8, 1.2], [44, -23.5, 1.4, 1.8], [34.5, -32.5, 1.4, 1.8]];
  for (const [x, z, w, d] of places.filter((r) => clear(r[0], r[1], r[2], r[3]))) {
    draped(souk, 'art', 0xffffff, x, z, w, d, 0.016, 'rug6');
    kit.softly(() => {
      for (let px = x - w / 2 + 0.22; px < x + w / 2 - 0.1; px += 0.3) for (let pz = z - d / 2 + 0.25; pz < z + d / 2 - 0.2; pz += 0.42) souk.put('babouche', px, walkHeight(px, pz) + 0.02, pz, Math.PI / 2 + random() * 0.2 - 0.1, { tint: pick([...DYES, 0xffffff], random) });
    });
  }
}

// Strings of little flags and lamps over the open squares, well above every head.
function bunting(souk: Souk): void {
  const { kit } = souk;
  const random = seeded(9021);
  const lines: readonly (readonly [number, number, number, number, number])[] = [
    [-44, -27, -28, -20, 4.3], [-44, -18, -28, -27, 4.4], [-44, -15, -28, -16, 4.5], [30, -35, 48, -24, 4.4], [30, -24, 48, -33, 4.5], [30, -29, 48, -29, 4.7], [-14, 30, 14, 36, 4.9], [-14, 39, 14, 28, 5.1],
  ];
  kit.softly(() => {
    for (const [x0, z0, x1, z1, y] of lines) {
      const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.6);
      const at = (t: number): [number, number, number] => [x0 + (x1 - x0) * t, y - 2.4 * t * (1 - t), z0 + (z1 - z0) * t];
      const yaw = Math.atan2(-(z1 - z0), x1 - x0);
      for (let i = 0; i < n; i++) {
        kit.rod('metal', 0x241c14, at(i / n), at((i + 1) / n), 0.008);
        const [x, h, z] = at((i + 0.5) / n);
        if (i % 4 === 2) lantern(souk, x, h - 0.03, z, 0.34, i, Math.floor(random() * 9));
        else kit.add('fabric', new THREE.CircleGeometry(0.19, 3, -Math.PI / 2), pick(DYES, random), x, h - 0.19, z, new THREE.Euler(0, yaw, 0));
      }
    }
  });
}

// The tailor's floor, hangings and door signs: all flat or out of reach.
function shop(souk: Souk): void {
  const { kit } = souk;
  const { x0, x1, z0, z1 } = SOUK_SHOP;
  // Small cut tiles, muted, so that the rugs and the cloth lead.
  for (let x = x0; x < x1; x += 1.2) for (let z = z0; z < z1; z += 1.2) kit.lay('art', 0xb89878, Math.min(1.2, x1 - x), Math.min(1.2, z1 - z), x + Math.min(1.2, x1 - x) / 2, 0.006, z + Math.min(1.2, z1 - z) / 2, 'zellige3');
  kit.lay('art', 0xffffff, 4.6, 3.4, 20.4, 0.012, 37.6, 'rug0');
  kit.lay('art', 0xffffff, 3.2, 2.2, 23, 0.012, 30.6, 'rug2');
  kit.lay('art', 0xffffff, 2.4, 1.6, 26, 0.018, 34.2, 'rug5');
  kit.softly(() => {
    // Shirts and jackets on a rail under the ceiling.
    kit.rod('metal', 0xd9ae58, [16.6, 2.95, 29], [16.6, 2.95, 31.6], 0.02);
    for (let i = 0; i < 9; i++) {
      kit.with(16.6, 2.25, 29.2 + i * 0.28, 0, () => {
        kit.panel('fabric', DYES[(i * 3) % DYES.length]!, 0.46, 0.66, 0, 0, 0);
        for (const side of [-1, 1]) kit.add('fabric', new THREE.PlaneGeometry(0.13, 0.5), DYES[(i * 3) % DYES.length]!, side * 0.27, 0.4, 0, new THREE.Euler(0, 0, side * 0.3));
      });
    }
  });
  for (const [x, z, yaw] of [[13.92, 33.3, -Math.PI / 2], [28.08, 33.5, Math.PI / 2]] as const) kit.with(x, walkHeight(x, z), z, yaw, () => kit.panel('art', 0xffffff, 1.9, 0.44, 0, 3.05, 0.01, 'sign8'));
}

// Cats where no one needs to go round them.
function cats(souk: Souk): void {
  const spots: readonly (readonly ['cat' | 'cat-asleep', number, number, number, number])[] = [
    ['cat', -12.6, -19.7, 0.3, 0xe8a860],
    ['cat', 33.6, -8.7, 1.9, 0x505050],
    ['cat', -48.7, 22.7, -1.2, 0xffffff],
    ['cat', 4.5, -5.7, 1.4, 0xd09050],
    ['cat-asleep', -23.6, 6.8, 2.1, 0xffffff],
  ];
  souk.kit.softly(() => {
    for (const [model, x, z, yaw, tint] of spots) souk.put(model, x, walkHeight(x, z), z, yaw, { tint });
  });
}
