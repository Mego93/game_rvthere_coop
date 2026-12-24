import type { SoukSolid } from '@lodgy/shared';
import * as THREE from 'three';
import { bagRow, conicalBasket, hat, stool, streetLamp, wovenPlate } from './soukCraft';
import { DYES, SPICES, lantern, pick, spiceCone, teaTray, type Souk } from './soukGoods';

// The market islands of the squares, each drawn about its middle with its long side along x.
type Draw = (souk: Souk, w: number, d: number, h: number, random: () => number) => void;

const PALE = [0xd9b36a, 0xc89c54, 0xe8cc8c, 0xb88a48] as const;

// Places spread over w by d, one in each cell of about `pitch`, a little out of line.
function spread(w: number, d: number, pitch: number, random: () => number, make: (x: number, z: number, i: number) => void): void {
  const [nx, nz] = [Math.max(1, Math.round(w / pitch)), Math.max(1, Math.round(d / pitch))];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const slack = pitch * 0.12;
      make(-w / 2 + ((i + 0.5) * w) / nx + (random() - 0.5) * slack, -d / 2 + ((j + 0.5) * d) / nz + (random() - 0.5) * slack, i * nz + j);
    }
  }
}

// The low stage goods stand on: boards under a mat or a cloth.
function dais(souk: Souk, w: number, d: number, high: number, tile: string): void {
  const { kit } = souk;
  kit.box('wood', 0x6f4a2c, w, high, d, 0, -0.03, 0, 0.02);
  kit.lay('art', 0xffffff, w - 0.02, d - 0.02, 0, high - 0.026, 0, tile);
}

// A striped parasol over an island, its rim well above every head.
function parasol(souk: Souk, r: number, random: () => number): void {
  const { kit } = souk;
  const dye = pick(DYES, random);
  kit.cylinder('wood', 0x8a5a34, 0.028, 0.035, 3.2, 0, 0, 0, 6);
  kit.softly(() => {
    for (let i = 0; i < 8; i++) {
      kit.add('plain', new THREE.ConeGeometry(r, 0.45, 1, 1, true, (i * Math.PI) / 4, Math.PI / 4), i % 2 ? 0xf2e6c4 : dye, 0, 3.02, 0);
      const a = (i + 0.5) * (Math.PI / 4);
      kit.add('fabric', new THREE.CircleGeometry(r * 0.17, 3, -Math.PI / 2), i % 2 ? 0xf2e6c4 : dye, Math.sin(a) * r * 0.9, 2.74, Math.cos(a) * r * 0.9, new THREE.Euler(0, a, 0));
    }
  });
}

const baskets: Draw = (souk, w, d, _h, random) => {
  const { kit } = souk;
  const high = 0.26;
  dais(souk, w, d, high, `mat${Math.floor(random() * 2)}`);
  spread(w - 0.08, d - 0.08, 0.42, random, (x, z, i) => {
    const y = high - 0.02;
    const kind = Math.floor(random() * 6);
    if (kind === 0) conicalBasket(souk, x, y, z, 0.13 + random() * 0.05, i, pick(DYES, random));
    else if (kind === 1) for (let k = 0; k < 3; k++) hat(souk, x, y + k * 0.06, z, i + k, pick(DYES, random));
    else for (let k = 0; k < 2 + (i % 4); k++) wovenPlate(souk, x + random() * 0.02, y + k * 0.055, z, 0.21 - k * 0.012, pick(DYES, random), 0.07);
  });
  // A few plates stood on edge along the two long sides, to show their rings.
  for (const side of [-1, 1]) {
    for (let x = -w / 2 + 0.3; x < w / 2 - 0.2; x += 0.55) kit.with(x, high + 0.2, side * (d / 2 - 0.05), 0, () => {
      const turn = new THREE.Euler(-side * 0.25, side < 0 ? Math.PI : 0, 0);
      kit.add('fabric', new THREE.CircleGeometry(0.2, 12), pick(PALE, random), 0, 0, 0, turn);
      kit.add('fabric', new THREE.RingGeometry(0.08, 0.13, 12), pick(DYES, random), 0, 0, side * 0.006, turn);
    });
  }
};

const lidded: Draw = (souk, w, d, _h, random) => {
  const high = 0.2;
  dais(souk, w, d, high, 'mat1');
  spread(w - 0.06, d - 0.06, 0.46, random, (x, z, i) => {
    if (i % 7 === 3) souk.put('basket-tall', x, high - 0.02, z, random() * 6.28, { scale: 1.3 });
    else conicalBasket(souk, x, high - 0.02, z, 0.15 + random() * 0.09, i, pick(DYES, random));
  });
};

const sacks: Draw = (souk, w, d, _h, random) => {
  const { kit } = souk;
  const high = 0.18;
  dais(souk, w, d, high, 'mat0');
  spread(w - 0.08, d - 0.08, 0.64, random, (x, z, i) => {
    if (i % 4 === 3) {
      for (let k = 0; k < 5; k++) hat(souk, x, high - 0.02 + k * 0.085, z, i + k, pick(DYES, random));
      return;
    }
    souk.put('sack', x, high - 0.02, z, random() * 6.28, { tint: i % 2 ? 0xffffff : 0xe0c8a0 });
    kit.turned('plain', SPICES[(i * 3) % SPICES.length]!, [[0.2, 0], [0.16, 0.07], [0.07, 0.16], [0.01, 0.21]], x, high + 0.42, z, 10);
  });
};

const bagRack: Draw = (souk, w, d, h, random) => {
  const { kit } = souk;
  const bench = 0.3;
  dais(souk, w, d, bench, 'rug6');
  for (const x of [-w / 2 + 0.04, 0, w / 2 - 0.04]) kit.cylinder('wood', 0x5a3820, 0.03, 0.035, h + 0.05, x, 0, 0, 6);
  for (const y of [h, h - 0.7, h - 1.33]) {
    for (const z of [-d / 2 + 0.1, d / 2 - 0.1]) bagRow(souk, -w / 2 + 0.04, w / 2 - 0.04, y, z, random);
    kit.box('wood', 0x5a3820, w, 0.035, 0.05, 0, y - 0.01, 0);
  }
};

const table: Draw = (souk, w, d, h, random) => {
  const { kit } = souk;
  const top = h - 0.06;
  kit.box('wood', 0x8a5a34, w, 0.06, d, 0, top - 0.06, 0, 0.015);
  for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) kit.box('wood', 0x5a3820, 0.07, top, 0.07, x, -0.03, z);
  // Cloth hung to the knees on all four sides.
  const rug = `rug${Math.floor(random() * 8)}`;
  for (const side of [-1, 1]) {
    kit.add('art', new THREE.PlaneGeometry(w, top - 0.16), 0xffffff, 0, top / 2 + 0.08, side * (d / 2 + 0.004), new THREE.Euler(0, side < 0 ? Math.PI : 0, 0), rug);
    kit.add('art', new THREE.PlaneGeometry(d, top - 0.16), 0xffffff, side * (w / 2 + 0.004), top / 2 + 0.08, 0, new THREE.Euler(0, (side * Math.PI) / 2, 0), rug);
  }
  spread(w - 0.1, d - 0.1, 0.3, random, (x, z, i) => {
    if (i % 3 === 0) {
      // Folded cloth.
      for (let k = 0; k < 3; k++) kit.box('fabric', pick(DYES, random), 0.24 - k * 0.01, 0.045, 0.2, x, top + k * 0.045, z, 0.015);
    } else {
      // Pouches with their clasps.
      kit.box('fabric', pick([...DYES, ...PALE], random), 0.22, 0.11 + random() * 0.05, 0.12, x, top, z, 0.04);
      kit.box('metal', 0xd9ae58, 0.13, 0.014, 0.02, x, top + 0.14, z);
    }
  });
};

const counter: Draw = (souk, w, d, _h, random) => {
  const { kit } = souk;
  kit.box('wood', 0x7a4c2a, w - 0.04, 0.86, d - 0.04, 0, -0.04, 0, 0.02);
  for (const side of [-1, 1]) for (let x = -w / 2 + 0.2; x < w / 2 - 0.15; x += 0.36) kit.add('art', new THREE.PlaneGeometry(0.34, 0.5), 0xffffff, x, 0.4, side * (d / 2 - 0.014), new THREE.Euler(0, side < 0 ? Math.PI : 0, 0), `zellige${Math.abs(Math.round(x * 5)) % 4}`);
  kit.box('stone', 0xe8d4b0, w, 0.06, d, 0, 0.82, 0, 0.015);
  // The lit case: trays of bread, pastries and olives under glass.
  spread(w - 0.2, d - 0.3, 0.2, random, (x, z, i) => {
    kit.add('plain', new THREE.SphereGeometry(0.075, 8, 5), pick([0xd9a050, 0xc07830, 0xe8c070, 0x6a7a2a, 0x8a2a1a], random), x, 0.93, z);
    if (i % 3 === 0) kit.add('plain', new THREE.SphereGeometry(0.05, 6, 4), 0xe0b060, x + 0.04, 1.0, z);
  });
  kit.add('glass', new THREE.BoxGeometry(w - 0.08, 0.36, d - 0.14), 0xdff4ff, 0, 1.06, 0);
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) for (const z of [-d / 2 + 0.08, d / 2 - 0.08]) kit.box('metal', 0xd9ae58, 0.025, 0.38, 0.025, x, 0.88, z);
  for (const z of [-d / 2 + 0.08, d / 2 - 0.08]) {
    kit.box('metal', 0xd9ae58, w - 0.08, 0.025, 0.025, 0, 1.245, z);
    kit.box('glow', 0xfff0c8, w - 0.14, 0.025, 0.03, 0, 1.215, z);
  }
  teaTray(souk, -w / 4, 1.265, 0, random);
  for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) lantern(souk, x, 2.0, 0, 0.3, 1, 1);
  kit.rod('wood', 0x5a3820, [-w / 2 + 0.1, 0.9, 0], [-w / 2 + 0.1, 2.1, 0], 0.018);
  kit.rod('wood', 0x5a3820, [w / 2 - 0.1, 0.9, 0], [w / 2 - 0.1, 2.1, 0], 0.018);
  kit.rod('wood', 0x5a3820, [-w / 2 + 0.1, 2.1, 0], [w / 2 - 0.1, 2.1, 0], 0.018);
};

const crates: Draw = (souk, w, d, h, random) => {
  const { kit } = souk;
  const crate = (x: number, y: number, z: number, cw: number, ch: number, cd: number, yaw: number) =>
    kit.with(x, y, z, yaw, () => {
      for (const px of [-cw / 2 + 0.025, cw / 2 - 0.025]) for (const pz of [-cd / 2 + 0.025, cd / 2 - 0.025]) kit.box('wood', 0x7a5030, 0.05, ch, 0.05, px, 0, pz);
      for (let k = 0; k < 2; k++) {
        const at = 0.04 + k * (ch - 0.17);
        for (const pz of [-cd / 2 + 0.008, cd / 2 - 0.008]) kit.box('wood', pick([0xc09058, 0xa87a48], random), cw, 0.11, 0.016, 0, at, pz);
        for (const px of [-cw / 2 + 0.008, cw / 2 - 0.008]) kit.box('wood', pick([0xc09058, 0xa87a48], random), 0.016, 0.11, cd, px, at, 0);
      }
      kit.box('wood', 0x8a6038, cw - 0.04, 0.03, cd - 0.04, 0, ch - 0.2, 0);
    });
  const fruit = (x: number, y: number, z: number, cw: number, cd: number, colour: number) =>
    spread(cw - 0.14, cd - 0.14, 0.17, random, (fx, fz) => kit.add('plain', new THREE.SphereGeometry(0.085, 8, 5), colour, x + fx, y, z + fz));
  const [cw, ch] = [w / 2 - 0.01, h * 0.55];
  for (const side of [-1, 1]) {
    crate((side * w) / 4, 0, 0, cw, ch, d, 0);
    fruit((side * w) / 4, ch - 0.1, 0, cw, d, side < 0 ? 0xf0901a : 0x8aa030);
  }
  crate(0, ch, 0, cw * 0.9, h * 0.4, d * 0.7, 0.16);
  fruit(0, ch + h * 0.4 - 0.1, 0, cw * 0.9, d * 0.7, 0xc0301c);
};

const stools: Draw = (souk, w, d, h, random) => {
  const { kit } = souk;
  kit.box('wood', 0x8a5a34, w, 0.05, d, 0, h - 0.09, 0, 0.015);
  for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) kit.box('wood', 0x5a3820, 0.05, h - 0.06, 0.05, x, -0.03, z);
  teaTray(souk, 0, h - 0.04, 0, random);
  stool(souk, w / 2 - 0.2, -0.05, d / 2 - 0.2);
};

const lamp: Draw = (souk, w, d) => {
  const { kit } = souk;
  kit.box('stone', 0xb89878, w, 0.34, d, 0, -0.03, 0, 0.04);
  kit.turned('metal', 0x8a7a44, [[0.17, 0.3], [0.13, 0.5], [0.08, 0.62]], 0, 0, 0, 8);
  streetLamp(souk, 0, 0, 0);
};

const DRAWS: Record<string, Draw> = { baskets, lidded, sacks, bagRack, table, counter, crates, stools, lamp };

export function drawIsland(souk: Souk, solid: SoukSolid, random: () => number): void {
  const long = solid.w >= solid.d;
  const [w, d] = long ? [solid.w, solid.d] : [solid.d, solid.w];
  const kind = solid.key.slice('souk.isle.'.length);
  souk.kit.with(solid.x, solid.floor, solid.z, long ? 0 : Math.PI / 2, () => {
    DRAWS[kind]!(souk, w, d, solid.h, random);
    if ((kind === 'baskets' || kind === 'table' || kind === 'counter' || kind === 'sacks') && random() < 0.5) parasol(souk, Math.min(1.5, w * 0.55 + 0.2), random);
    // A second bunch of goods on a pole: hats and bags over the stage.
    if (kind === 'lidded') {
      souk.kit.cylinder('wood', 0x6f4a2c, 0.025, 0.03, 2.1, 0, 0, 0, 6);
      for (let i = 0; i < 4; i++) hat(souk, 0, 1.3 + i * 0.24, 0, i, pick(DYES, random));
      spiceCone(souk, w / 2 - 0.16, 0.18, d / 2 - 0.16, 0.11, pick(SPICES, random));
    }
  });
}
