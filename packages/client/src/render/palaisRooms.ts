import {
  EAST, NORTH, PALAIS_ARCH, PALAIS_DOOR, PALAIS_FLOOR, PALAIS_FLOORS, PALAIS_HEIGHTS, PALAIS_POOLS, PALAIS_ROOMS, PALAIS_SOLIDS, PALAIS_TABLE, PALAIS_SEATS, SOUTH, WEST, type RoomSolid,
} from '@lodgy/shared';
import * as THREE from 'three';
import {
  CEDAR, CHINA, GOLD, LEATHER, MARBLE, PLAIN, PLASTER, STUCCO, TILE, TONE, VELVET, WOOD, archBand, archFace, archSlab, bar, barShelf, candle, chandelier, column, curtain, divan, fanous, guestTable, painting, planter, plate, pouf, sconce,
  starLamp, stoolHigh, swags, trayTable, wineGlass, within,
} from './palaisFurniture';
import type { Finish, RoomKit } from './palaisKit';
import { PALAIS_MODELS } from './palaisModels';
import { SIGNS } from './palaisSheet';

// The three parts of the restaurant: the courtyard at night, the dining room and the great room behind the curtains.

const M = PALAIS_MODELS;
const H = PALAIS_HEIGHTS;
const F = PALAIS_FLOOR;
const BLUE = 0x2f5cff;
const RED = 0xff2338;
const TERRACOTTA = 0xb8694a;
const SLATE: Finish = { layer: 'slate', metres: 1.8, gloss: 0.9 };
export const BALL = { x: 0, y: 4.1, z: 17.4, r: 0.42 } as const;

type Build = (s: RoomSolid) => void;

// A dressed wall face: its foot along z = 0, the room before it to -z.
function face(kit: RoomKit, w: number, h: number, x: number, plaster: number, dado: { finish: Finish; colour: number; high: number }): void {
  kit.panel(w, h, PLASTER, plaster, x, 0, -0.004, { u0: 0, u1: w / 2.4, v0: 0, v1: h / 2.4 });
  kit.panel(w, dado.high, dado.finish, dado.colour, x, 0, -0.018, { u0: 0, u1: w / (dado.finish.metres ?? 1), v0: 0, v1: dado.high / (dado.finish.metres ?? 1) });
  kit.box(w, 0.14, 0.05, WOOD, TONE.ebony, x, 0, -0.02);
  kit.box(w, 0.06, 0.06, GOLD, TONE.gold, x, dado.high, -0.02);
  kit.panel(w, 0.55, STUCCO, 0xf0d9ac, x, h - 0.72, -0.02, { u0: 0, u1: w / 1.1, v0: 0, v1: 0.5 });
  kit.box(w, 0.05, 0.08, GOLD, TONE.gold, x, h - 0.77, -0.03);
  kit.box(w, 0.18, 0.16, CEDAR, 0xffffff, x, h - 0.18, -0.07);
}

function courtyard(kit: RoomKit): void {
  const tiles = { finish: TILE, colour: 0xffffff, high: 1.15 };
  const room = PALAIS_ROOMS.courtyard;
  const long = room.z1 - room.z0;
  const sides = [{ x: room.x0, yaw: EAST, light: BLUE }, { x: room.x1, yaw: WEST, light: RED }];
  for (const { x, yaw, light } of sides) kit.with(x, 0, (room.z0 + room.z1) / 2, yaw, () => {
    face(kit, long, H.courtyard, 0, TERRACOTTA, tiles);
    for (let i = -3; i <= 2; i++) {
      const at = i * 3 * (yaw === EAST ? -1 : 1) + (yaw === EAST ? 0.9 : -0.9) * -1;
      if (Math.abs(at) > long / 2 - 1.1) continue;
      archBand(kit, 1.35, 2.9, 0.16, 0.06, STUCCO, 0xf0d9ac, at, 0.12, -0.02);
      archFace(kit, 1.35, 2.9, { ...PLASTER, metres: 2 }, 0x3b1d22, at, 0.12, -0.022);
      fanous(kit, at, 1.95, -0.2, 0.62, i % 2 ? TONE.warm : light, 2.85);
      kit.lamp(TONE.warm, 2.6, 0.4, at, 2.1, -0.5);
      // The lit windows of the rooms above.
      archBand(kit, 0.7, 1.05, 0.07, 0.05, CEDAR, 0xffffff, at, 3.55, -0.02);
      archFace(kit, 0.7, 1.05, { layer: 'cedar', metres: 0.35, glow: 0.8 }, 0xffb45a, at, 3.55, -0.022);
      kit.glow('halo', 1.6, TONE.warm, 0.16, at, 4.05, -0.15);
      kit.lamp(light, 6.5, 1.5, at + 1.5, 0.5, -0.7);
    }
  });
  kit.with(0, 0, room.z1, NORTH, () => {
    face(kit, 16, H.courtyard, 0, TERRACOTTA, tiles);
    // The street door, shut behind the group.
    archBand(kit, 2.2, 3.1, 0.26, 0.07, STUCCO, 0xf0d9ac, 0, 0, -0.01);
    archFace(kit, 2.2, 3.1, { ...CEDAR, metres: 0.8 }, 0xffffff, 0, 0, -0.03);
    kit.box(0.03, 2.9, 0.03, WOOD, TONE.ebony, 0, 0, -0.045);
    for (const x of [-0.2, 0.2]) kit.lathe([[0.05, -0.012], [0.062, 0], [0.05, 0.012]], GOLD, TONE.gold, x, 1.15, -0.06, 14, new THREE.Euler(Math.PI / 2, 0, 0));
    for (const x of [-1.75, 1.75]) sconce(kit, x, 2.35, 0, TONE.warm, 1);
    for (const [x, tone] of [[-4.6, RED], [4.6, BLUE]] as const) {
      archBand(kit, 2.2, 2.7, 0.18, 0.06, STUCCO, 0xf0d9ac, x, 0.42, -0.02);
      archFace(kit, 2.2, 2.7, { ...TILE, metres: 1.1 }, 0xffffff, x, 0.42, -0.022);
      kit.lamp(tone, 6, 1.4, x, 1.2, -1);
    }
  });
  kit.with(0, 0, room.z0, SOUTH, () => {
    for (const side of [-1, 1]) {
      const w = 8 - PALAIS_DOOR.x;
      face(kit, w, H.courtyard, side * (PALAIS_DOOR.x + w / 2), 0xc98a4c, tiles);
      archBand(kit, 1.5, 2.6, 0.16, 0.06, STUCCO, 0xf0d9ac, side * 4.9, 0.5, -0.02);
      archFace(kit, 1.5, 2.6, { layer: 'cedar', metres: 0.5, glow: 0.7 }, 0xffa84a, side * 4.9, 0.5, -0.022);
      sconce(kit, side * 2.95, 2.5, 0, TONE.warm, 1.3);
      kit.lamp(side < 0 ? RED : BLUE, 6, 1.1, side * 6.6, 0.9, -0.9);
    }
    // Over the door: the lintel, its arch and the name of the house.
    const top = PALAIS_DOOR.height + 0.3;
    kit.box(PALAIS_DOOR.x * 2, H.courtyard - top, 1, PLASTER, 0xc98a4c, 0, top, 0.5);
    archSlab(kit, PALAIS_DOOR.x * 2, top - F.dining, PALAIS_DOOR.x * 2 - 0.2, PALAIS_DOOR.height - 0.35, 1, STUCCO, 0xf0d9ac, 0, F.dining, 1);
    archBand(kit, PALAIS_DOOR.x * 2 - 0.05, PALAIS_DOOR.height, 0.24, 0.08, { ...TILE, metres: 0.6 }, 0xffffff, 0, F.dining, -0.01);
    kit.panel(4.2, 0.72, { layer: 'signs', glow: 2.2 }, 0xffe0a0, 0, 3.72, -0.05, { ...SIGNS.palais, v0: 0.76, v1: 0.99 });
    for (const [w, h, x, y] of [[4.36, 0.05, 0, 3.67], [4.36, 0.05, 0, 4.44], [0.05, 0.8, -2.16, 3.67], [0.05, 0.8, 2.16, 3.67]] as const) kit.box(w, h, 0.08, GOLD, TONE.gold, x, y, -0.05);
    kit.lamp(0xffcf80, 5, 1.2, 0, 4, -0.9);
    kit.lamp(TONE.warm, 4, 1, 0, 2.4, 0.6);
  });
  for (const x of [-1.45, 1.45]) for (const side of [-1]) curtain(kit, x > 0 ? 0.15 : -0.15, F.dining, 8.12, 1.05, 2.75, 1.25, x > 0 ? 1 : (side as -1), TONE.wine);

  // The paving, wet from the fountains, and the pools beside the path.
  for (const f of PALAIS_FLOORS) if (f.id.startsWith('yard') || f.id === 'path') kit.floor(f.x1 - f.x0, f.z1 - f.z0, SLATE, 0x9fb0b8, (f.x0 + f.x1) / 2, 0, (f.z0 + f.z1) / 2, 1);
  for (const p of PALAIS_POOLS) {
    const [w, d, x, z] = [p.x1 - p.x0, p.z1 - p.z0, (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2];
    kit.floor(w, d, PLAIN, 0x0c3a48, x, F.water, z, 1, true);
    for (const [bw, bd, bx, bz] of [[w + 0.3, 0.15, x, p.z0 - 0.075], [w + 0.3, 0.15, x, p.z1 + 0.075], [0.15, d, p.x0 - 0.075, z], [0.15, d, p.x1 + 0.075, z]] as const) kit.box(bw, 0.09, bd, { ...TILE, metres: 0.45 }, 0xffffff, bx, -0.075, bz);
    // Light from under the water, and candles afloat.
    for (const dz of [-4, 0, 4]) kit.lamp(p.x0 < 0 ? 0x2f7dff : 0xff3a4a, 4.6, 1, x, 0.35, z + dz);
    for (let i = 0; i < 9; i++) {
      const [cx, cz] = [x + Math.sin(i * 2.4) * w * 0.34, p.z0 + 0.8 + (i * (d - 1.6)) / 8];
      kit.softly(() => {
        kit.lathe([[0, -0.01], [0.07, 0], [0.1, 0.035], [0.09, 0.035], [0.06, 0.012], [0, 0.012]], { layer: 'plain', gloss: 0.8, glow: 0.2 }, 0xffd9a0, cx, F.water, cz, 10);
        for (let k = 0; k < 3; k++) kit.lathe([[0, 0], [0.028, 0.004], [0.03, 0.012]], { layer: 'plain', gloss: 0.3 }, 0xc01a3c, cx + Math.sin(i + k * 2.1) * 0.2, F.water, cz + Math.cos(i + k * 2.1) * 0.2, 6);
      });
      kit.glow('flame', 0.15, TONE.candle, 1.5, cx, F.water + 0.03, cz);
      kit.glow('halo', 0.5, TONE.candle, 0.25, cx, F.water + 0.1, cz);
    }
  }
  // Lamps strung over the yard from wall to wall.
  for (let line = 0; line < 6; line++) {
    const z = 10.6 + line * 2.9;
    const n = kit.lite ? 8 : 16;
    const at = (t: number): [number, number, number] => [-7.95 + t * 15.9, 4.75 - Math.sin(t * Math.PI) * 0.55, z + (line % 2 ? 1 : -1) * (t - 0.5) * 1.6];
    for (let i = 0; i < n; i++) {
      kit.rod(at(i / n), at((i + 1) / n), 0.008, PLAIN, 0x120c0a, 3);
      if (i === 0) continue;
      const [x, y, pz] = at(i / n);
      kit.glow('point', 0.34, [0xffb458, 0xff5560, 0xffb458, 0x5a86ff][i % 4]!, 1.3, x, y - 0.05, pz);
    }
  }
  kit.rod([-7.95, 5, BALL.z], [7.95, 5, BALL.z], 0.014, PLAIN, 0x120c0a, 4);
  kit.rod([0, 5, BALL.z], [0, BALL.y + BALL.r, BALL.z], 0.014, GOLD, TONE.gold, 4);
  kit.lamp(0xcfe0ff, 9, 1.1, BALL.x, BALL.y - 0.7, BALL.z);
  // Stars over the open roof, and the teeth of the walls against them.
  for (let i = 0; i < 90; i++) {
    const [a, r] = [i * 2.399, 6 + (i % 13) * 2.4];
    kit.zone('sky', null, () => kit.glow('point', 0.16 + (i % 5) * 0.05, i % 4 ? 0xcfdcff : 0xffe2b8, 0.8, Math.sin(a) * r, 22 + ((i * 7) % 9), 18 + Math.cos(a) * r));
  }
  for (const [x, z, along] of [[-8.5, 18, false], [8.5, 18, false], [0, 27.5, true], [0, 8.5, true]] as const) for (let i = -8; i <= 8; i++) {
    const p = i * 1.06;
    kit.with(along ? x + p : x, H.courtyard, along ? z : z + p, along ? 0 : EAST, () => {
      kit.box(0.6, 0.3, 0.5, PLASTER, TERRACOTTA, 0, 0, 0);
      kit.box(0.3, 0.28, 0.5, PLASTER, TERRACOTTA, 0, 0.3, 0);
    });
  }
}

function laidTable(kit: RoomKit): void {
  within(kit, PALAIS_TABLE, (w, d, h) => {
    kit.box(w, 0.075, d, { ...WOOD, metres: 1.3 }, 0x7a452a, 0, h - 0.075, 0, undefined, 0.02);
    kit.box(w - 0.16, 0.1, d - 0.16, CEDAR, 0xc09070, 0, h - 0.17, 0);
    for (const x of [-1.6, 0, 1.6]) {
      kit.lathe([[0.2, 0.1], [0.12, 0.16], [0.07, 0.24], [0.11, 0.34], [0.09, 0.42], [0.16, 0.46]], WOOD, TONE.walnut, x, 0, 0, 14);
      kit.box(0.2, 0.1, d * 0.72, WOOD, TONE.walnut, x, 0, 0, undefined, 0.04);
    }
    kit.box(w - 0.9, 0.09, 0.09, WOOD, TONE.walnut, 0, 0.12, 0, undefined, 0.02);
    // A runner with gold ends down the middle.
    kit.lay(w - 0.5, 0.3, VELVET, TONE.red, 0, h + 0.004, 0);
    for (const x of [-1, 1]) kit.lay(0.1, 0.3, GOLD, TONE.gold, x * (w / 2 - 0.3), h + 0.006, 0);
    kit.shadow(w + 1.1, d + 1.1, 0, 0, 0);
  });
  const top = F.dining + PALAIS_TABLE.h;
  const { x, z } = PALAIS_TABLE;
  for (const { seat } of PALAIS_SEATS) {
    const [dx, dz] = [-Math.sin(seat.yaw), -Math.cos(seat.yaw)];
    const inward = Math.abs(dx) > 0.5 ? 0.56 : 0.5;
    const [px, pz] = [seat.x + dx * inward, seat.z + dz * inward];
    plate(kit, px, top, pz);
    wineGlass(kit, px + dx * 0.17 - dz * 0.12, top, pz + dz * 0.17 + dx * 0.12);
    wineGlass(kit, px + dx * 0.19 - dz * 0.02, top, pz + dz * 0.19 + dx * 0.02, 0xbfe6ff);
    for (const [side, long] of [[-0.145, 0.15], [0.145, 0.17]] as const) kit.box(Math.abs(dx) > 0.5 ? long : 0.012, 0.006, Math.abs(dx) > 0.5 ? 0.012 : long, GOLD, 0xf0dcae, px + dz * side, top, pz + dx * side);
  }
  for (const [cx, scale] of [[-1.05, 1], [1.05, 1]] as const) {
    kit.prop('candelabra', M.candelabra, x + cx, top, z, 0, { scale });
    for (const [a, up] of [[-0.123, 0.36], [0, 0.42], [0.123, 0.36]] as const) kit.glow('flame', 0.12, TONE.candle, 1.6, x + cx + a * scale, top + up * scale - 0.02, z);
    kit.glow('halo', 0.8, TONE.candle, 0.18, x + cx, top + 0.42, z);
    kit.lamp(TONE.candle, 4.6, 0.95, x + cx, top + 0.55, z);
  }
  kit.prop('roses', M.roses, x, top, z, 0.4, { scale: 0.8 });
  kit.prop('ice-bucket', M['ice-bucket'], x - 1.72, top, z - 0.3, 1, { scale: 0.75 });
  kit.prop('bottles', M.bottles, x + 0.52, top, z - 0.3, 0.5, { scale: 0.75 });
  for (const cx of [-1.45, -0.62, -0.32, 0.32, 0.66, 1.45]) {
    kit.lathe([[0.035, 0], [0.04, 0.03], [0.034, 0.03], [0.03, 0.006], [0, 0.006]], CHINA, 0xc0303c, x + cx, top, z + Math.sin(cx * 9) * 0.09, 9);
    kit.glow('flame', 0.08, TONE.candle, 1.4, x + cx, top + 0.012, z + Math.sin(cx * 9) * 0.09);
  }
  // Small dishes to share, along the side nobody sits at.
  for (const [cx, tone] of [[-1.15, 0xc8742e], [-0.4, 0x5c7a2c], [0.1, 0xa8322a], [1.35, 0xd8a03c]] as const) {
    kit.lathe([[0.03, 0], [0.07, 0.02], [0.095, 0.05], [0.088, 0.05], [0.06, 0.028], [0, 0.025]], CHINA, 0x2a5fa8, x + cx, top, z - 0.36, 14);
    kit.ball(0.07, { layer: 'plaster', metres: 0.1, gloss: 0.3 }, tone, x + cx, top + 0.035, z - 0.36, 0.45);
  }
}

function dining(kit: RoomKit): void {
  const room = PALAIS_ROOMS.dining;
  const panels = { finish: CEDAR, colour: 0xd8a888, high: 1.05 };
  const wall = 0xa5562e;
  const h = H.dining - F.dining;
  const y = F.dining;
  const [cx, cz] = [0, (room.z0 + room.z1) / 2];
  kit.floor(14, 13, { ...WOOD, metres: 1.7, gloss: 0.8 }, 0x7c4a30, cx, y, cz, 0.62);
  for (const [x, yaw, pictures] of [[room.x0, EAST, [0, 3]], [room.x1, WEST, [2, 1]]] as const) kit.with(x, y, cz, yaw, () => {
    face(kit, 13, h, 0, wall, panels);
    const s = yaw === EAST ? 1 : -1;
    painting(kit, pictures[0] as 0, s * -2.9, 1.42, 0, 1.9, 1.35);
    painting(kit, pictures[1] as 0, s * 4.4, 1.5, 0, 1.2, 1.5);
    for (const at of [-4.6, -1.05, 1.7]) sconce(kit, s * at, 2.2, 0, TONE.warm, 0.75);
  });
  kit.with(0, y, room.z1, NORTH, () => {
    for (const side of [-1, 1]) {
      const w = 7 - PALAIS_DOOR.x;
      face(kit, w, h, side * (PALAIS_DOOR.x + w / 2), wall, panels);
      sconce(kit, side * 1.85, 2.2, 0, TONE.warm, 0.75);
      painting(kit, side < 0 ? 1 : 0, side * 3.9, 1.35, 0, 1.6, 1.3);
    }
    kit.box(2.4, h - PALAIS_DOOR.height, 0.03, PLASTER, wall, 0, PALAIS_DOOR.height, -0.01);
    archBand(kit, 2.3, PALAIS_DOOR.height, 0.2, 0.07, STUCCO, 0xf0d9ac, 0, 0, 0);
  });
  kit.with(0, y, room.z0, SOUTH, () => {
    for (const side of [-1, 1]) face(kit, 7 - PALAIS_ARCH.x, h, side * (PALAIS_ARCH.x + (7 - PALAIS_ARCH.x) / 2), wall, panels);
  });
  // The ceiling: carved squares between dark beams.
  kit.box(16, 0.12, 14, { ...CEDAR, metres: 1.6 }, 0xb08468, 0, H.dining, cz);
  for (let i = -4; i <= 4; i++) kit.box(0.16, 0.2, 13, WOOD, TONE.ebony, i * 1.6, H.dining - 0.2, cz);
  for (let i = 0; i < 9; i++) kit.box(14, 0.14, 0.12, WOOD, TONE.ebony, 0, H.dining - 0.14, room.z0 + 0.1 + i * 1.6);
  chandelier(kit, 0, 2.95, 3, H.dining, 1.1, 2.6);
  for (const x of [-4.6, 4.6]) for (const z of [-1.8, 5]) starLamp(kit, x, 3.15, z, H.dining, 0.75, 0.85);

  // The red curtains, tied open before the great room.
  for (const side of [-1, 1] as const) {
    curtain(kit, side * 0.75, y, -4.76, 3.35, 4.45, 1.45, side, TONE.red);
    kit.softly(() => kit.panel(1.1, 4.3, { ...VELVET, metres: 1 }, 0x6d0a18, side * 4.75, y, -4.9, { u0: 0, u1: 1.3, v0: 0, v1: 4 }, new THREE.Euler(0, Math.PI, 0)));
    // Light from below on the cloth.
    kit.lamp(0xff8a50, 4.6, 1.5, side * 2.6, y + 0.35, -3.9);
    kit.lamp(0xffa060, 4, 0.8, side * 2.2, y + 3.4, -3.8);
  }
  swags(kit, 0, y + 4.62, -4.66, 10.6, 0.95, 6, TONE.red);
  // The rug under the table and the one the dancers have.
  kit.lay(6.4, 3.9, { layer: 'rug', gloss: 0.05 }, 0xffffff, 0, y + 0.008, 3.1, { u0: 0, u1: 1, v0: 0, v1: 1 });
  laidTable(kit);
  // The dais of the band.
  const dais = PALAIS_FLOORS.find((f) => f.id === 'dais')!;
  kit.box(dais.x1 - dais.x0, dais.y - y, dais.z1 - dais.z0, CEDAR, 0xffffff, (dais.x0 + dais.x1) / 2, y, (dais.z0 + dais.z1) / 2);
  kit.lay(dais.x1 - dais.x0 - 0.1, dais.z1 - dais.z0 - 0.1, { layer: 'rugBlue', gloss: 0.05 }, 0xffffff, (dais.x0 + dais.x1) / 2, dais.y + 0.006, (dais.z0 + dais.z1) / 2, { u0: 0, u1: 1, v0: 0, v1: 1 });
  kit.box(0.05, 0.035, dais.z1 - dais.z0, GOLD, TONE.gold, dais.x1 - 0.02, dais.y - 0.03, (dais.z0 + dais.z1) / 2);
  kit.lamp(TONE.warm, 4, 0.8, -5.2, 2.6, -1.8);
}

function hall(kit: RoomKit): void {
  const room = PALAIS_ROOMS.hall;
  const cz = (room.z0 + room.z1) / 2;
  const ochre = 0xd89040;
  const tiles = { finish: TILE, colour: 0xffffff, high: 1.2 };
  const long = room.z1 - room.z0;
  kit.floor(24, -17.4 - room.z0 + long - 2.6 + 0.0001, MARBLE, 0xd8c0a0, 0, 0, (room.z1 - 17.4) / 2, 0.55);
  for (const [x, yaw] of [[room.x0, EAST], [room.x1, WEST]] as const) kit.with(x, 0, cz, yaw, () => {
    face(kit, long, H.hall, 0, ochre, tiles);
    const s = yaw === EAST ? 1 : -1;
    if (yaw === EAST) {
      painting(kit, 0, s * 3.2, 1.7, 0, 2.2, 1.6);
      painting(kit, 1, 0, 1.7, 0, 1.5, 1.8);
      painting(kit, 2, s * -3.2, 1.7, 0, 1.3, 1.8);
    } else painting(kit, 3, s * -5.3, 1.7, 0, 1.8, 1.6);
    for (const at of [-4.9, -1.7, 1.7, 4.9]) if (yaw === EAST) sconce(kit, at, 2.5, 0, TONE.warm, 1);
    for (const at of [-5, -2.5, 0, 2.5, 5]) {
      archBand(kit, 0.9, 1.2, 0.09, 0.06, STUCCO, 0xf0d9ac, at, 4, -0.02);
      archFace(kit, 0.9, 1.2, { layer: 'cedar', metres: 0.45, glow: 0.7 }, 0xff9d4a, at, 4, -0.022);
    }
  });
  kit.with(0, 0, room.z0, SOUTH, () => {
    face(kit, 24, H.hall, 0, ochre, { ...tiles, high: 1.5 });
    for (const [x, w] of [[-9.4, 2.2], [-5, 3.6], [0, 2.6], [5, 3.6], [9.4, 2.2]] as const) {
      const high = Math.min(3.9, w * 1.25);
      archBand(kit, w, high, 0.24, 0.07, STUCCO, 0xf6dfb4, x, 0.32, -0.01);
      archFace(kit, w, high, x === 0 ? { ...TILE, metres: 1.2 } : { ...PLASTER, metres: 2 }, x === 0 ? 0xffffff : 0x8a2f22, x, 0.32, -0.03);
      if (x !== 0) painting(kit, Math.abs(x) > 6 ? (x > 0 ? 1 : 2) : x > 0 ? 3 : 0, x, 1.75, -0.04, Math.min(1.9, w * 0.6), 1.35);
      kit.lamp(TONE.warm, 4, 0.75, x, 3, -0.9);
    }
    for (const x of [-7.4, -2.4, 2.4, 7.4]) sconce(kit, x, 2.9, 0, TONE.warm, 0.9);
  });
  kit.with(0, 0, room.z1, NORTH, () => {
    for (const side of [-1, 1]) {
      const w = 12 - PALAIS_ARCH.x;
      face(kit, w, H.hall, side * (PALAIS_ARCH.x + w / 2), ochre, tiles);
      painting(kit, side < 0 ? 3 : 1, side * 8.8, 1.75, 0, 1.7, 1.4);
      for (const x of [4.4, 10.6]) sconce(kit, side * x, 2.5, 0, TONE.warm, 0.9);
    }
  });
  // The way in: a wide low arch, tiled on the hall's side.
  const w = PALAIS_ARCH.x * 2;
  kit.box(w, H.hall - PALAIS_ARCH.height - 0.3, 0.6, PLASTER, ochre, 0, PALAIS_ARCH.height + 0.3, -5.3);
  archSlab(kit, w, PALAIS_ARCH.height, w - 0.1, PALAIS_ARCH.height - 0.3, 0.6, STUCCO, 0xf6dfb4, 0, 0.3, -5);
  kit.with(0, 0, room.z1, NORTH, () => kit.panel(w, 0.8, { ...TILE, metres: 0.8 }, 0xffffff, 0, PALAIS_ARCH.height + 0.5, -0.02, { u0: 0, u1: w / 0.8, v0: 0, v1: 1 }));

  // The carved ceiling: deep squares, each with its star.
  kit.box(26, 0.12, long + 1, { ...CEDAR, metres: 2 }, 0xf0c8a0, 0, H.hall, cz);
  for (let i = -6; i <= 6; i++) kit.box(0.22, 0.26, long, WOOD, TONE.walnut, i * 2, H.hall - 0.26, cz);
  for (let i = 0; i <= 7; i++) kit.box(24, 0.2, 0.18, WOOD, TONE.walnut, 0, H.hall - 0.2, room.z0 + 0.1 + i * 2.03);
  if (!kit.lite) for (let i = -6; i <= 5; i++) for (let j = 0; j < 7; j++) kit.lathe([[0, -0.13], [0.09, -0.08], [0.06, -0.04], [0.16, 0]], GOLD, TONE.gold, i * 2 + 1, H.hall, room.z0 + 1.1 + j * 2.03, 8);
  // Arches from column to column.
  for (const x of [-6.4, 6.4]) {
    for (const [z0, z1] of [[-5.6, -7.4], [-7.4, -11], [-11, -14.6], [-14.6, -20]] as const) {
      const span = z0 - z1;
      kit.with(x, 3.42, (z0 + z1) / 2, EAST, () => archSlab(kit, span, H.hall - 3.42, span - 0.55, Math.min(2.3, span * 0.8), 0.3, STUCCO, 0xf0cf98, 0, 0, 0.15));
    }
  }
  chandelier(kit, 0, 3.35, -11.4, H.hall, 1.55, 4.2);
  for (const x of [-9.4, 9.4]) for (const z of [-8.6, -12.2, -15.8]) starLamp(kit, x, 3.3, z, H.hall, 1, 1.15);
  for (const x of [-3.4, 3.4]) for (const z of [-8.6, -15.4]) starLamp(kit, x, 3.5, z, H.hall, 0.9, 0.95);
  for (const [x, z, rw, rd, blue] of [[0, -11.2, 4.2, 6.4, false], [-9.4, -11.9, 3.6, 7.6, true], [5, -18.6, 3.6, 1.7, false], [-5, -18.6, 3.6, 1.7, false]] as const) kit.lay(rw, rd, { layer: blue ? 'rugBlue' : 'rug', gloss: 0.05 }, 0xffffff, x, (z < -17.4 ? F.terrace : F.hall) + 0.008, z, { u0: 0, u1: 1, v0: 0, v1: 1 });
}

function steps(kit: RoomKit): void {
  const slab = (id: string, zone: string, mirror: number | null, finish: Finish, colour: number) => {
    const f = PALAIS_FLOORS.find((entry) => entry.id === id)!;
    kit.zone(zone, mirror, () => {
      kit.box(f.x1 - f.x0, f.y - 0.004, f.z1 - f.z0, { ...TILE, metres: 0.45 }, 0xffffff, (f.x0 + f.x1) / 2, 0, (f.z0 + f.z1) / 2);
      kit.lay(f.x1 - f.x0, f.z1 - f.z0, finish, colour, (f.x0 + f.x1) / 2, f.y, (f.z0 + f.z1) / 2);
    });
  };
  slab('door-step', 'courtyard', 0, MARBLE, 0xb0a090);
  slab('door', 'courtyard', 0, MARBLE, 0xb0a090);
  slab('arch', 'hall', kit.lite ? null : 0, MARBLE, 0xd8c0a0);
  slab('hall-step', 'hall', kit.lite ? null : 0, MARBLE, 0xd8c0a0);
  slab('terrace-step', 'hall', kit.lite ? null : 0, MARBLE, 0xd8c0a0);
  slab('terrace', 'hall', kit.lite ? null : 0, MARBLE, 0xc8a888);
}

function furniture(kit: RoomKit): Record<string, Build> {
  let plant = 0;
  let nth = 0;
  const wall = (colour: number): Build => (s) => kit.box(s.w, s.floor + s.h, s.d, PLASTER, colour, s.x, 0, s.z);
  return {
    'palais.wall.courtyard': wall(TERRACOTTA),
    'palais.wall.facade': wall(0xc98a4c),
    'palais.wall.dining': wall(0xa5562e),
    'palais.wall.arch': wall(0xd89040),
    'palais.wall.hall': wall(0xd89040),
    'palais.table': () => {},
    'palais.chair': (s) => {
      kit.prop('chair', M.chair, s.x, s.floor, s.z, s.yaw, { size: [s.w, s.h, s.d] });
      kit.shadow(0.95, 0.95, s.x, s.floor, s.z);
    },
    'palais.guestChair': (s) => {
      // Two kinds of chair, table by table.
      const wing = Math.round(s.z * 10) === -122;
      kit.prop(wing ? 'wing-chair' : 'guest-chair', wing ? M['wing-chair'] : M['guest-chair'], s.x, s.floor, s.z, s.yaw, { size: [s.w, s.h, s.d] });
      kit.shadow(0.85, 0.85, s.x, s.floor, s.z);
    },
    'palais.guestTable': (s) => guestTable(kit, s, nth++ % 2 ? TONE.linen : TONE.wine),
    'palais.fireBowl': (s) => within(kit, s, (w, _d, h) => {
      kit.box(w, 0.07, w, MARBLE, 0x8a7a68, 0, 0, 0, undefined, 0.015);
      kit.lathe([[w * 0.42, 0.07], [w * 0.3, 0.12], [w * 0.2, 0.3], [w * 0.26, 0.42], [w * 0.42, 0.47]], { ...TILE, metres: 0.5 }, 0xffffff, 0, 0, 0, 16);
      kit.prop('brazier', M.brazier, 0, 0.45, 0, s.z, { size: [w, h - 0.45, w] });
      for (const [x, z, size] of [[0, 0, 0.78], [0.09, 0.05, 0.56], [-0.08, 0.06, 0.52], [0.02, -0.09, 0.5]] as const) kit.glow('flame', size, 0xff8a2c, 1.5, x, h - 0.17, z);
      kit.glow('halo', 2.6, 0xff7a2a, 0.42, 0, h + 0.15, 0);
      kit.lamp(0xff8a3a, 5.2, 1.9, 0, h + 0.3, 0);
      kit.shadow(w * 1.8, w * 1.8, 0, 0, 0);
    }),
    'palais.planter': (s) => planter(kit, s, (['strelitzia', 'monstera', 'areca', 'alocasia'] as const)[plant++ % 4]!, s.z > 9 ? 1.05 : 0.9),
    'palais.torch': (s) => within(kit, s, (w, _d, h) => {
      kit.lathe([[w / 2, 0], [w / 2, 0.05], [w * 0.3, 0.1], [0.05, 0.2], [0.035, h * 0.5], [0.05, h * 0.52], [0.035, h * 0.55], [0.045, h - 0.24], [w * 0.5, h - 0.08], [w * 0.5, h], [w * 0.4, h], [0, h - 0.1]], GOLD, TONE.gold, 0, 0, 0, 16);
      kit.box(w * 0.98, 0.04, w * 0.98, MARBLE, 0x8a7a68, 0, 0, 0);
      for (const [x, z, size] of [[0, 0, 0.6], [0.06, 0.04, 0.42], [-0.06, 0.03, 0.4]] as const) kit.glow('flame', size, 0xff8a2c, 1.5, x, h - 0.05, z);
      kit.glow('halo', 2, 0xff7a2a, 0.4, 0, h + 0.2, 0);
      kit.lamp(0xff8a3a, 5, 1.6, 0, h + 0.3, 0);
    }),
    'palais.desk': (s) => within(kit, s, (w, d, h) => {
      kit.box(w - 0.06, h - 0.05, d - 0.05, CEDAR, 0xffffff, 0, 0, 0);
      kit.box(w, 0.05, d, WOOD, TONE.walnut, 0, h - 0.05, 0, undefined, 0.015);
      kit.box(w, 0.05, d, GOLD, TONE.gold, 0, 0, 0);
      kit.box(0.34, 0.025, 0.24, { layer: 'leather', metres: 0.6 }, TONE.wine, 0.05, h, 0.03, new THREE.Euler(0, 0.1, 0));
      kit.box(0.3, 0.012, 0.21, PLAIN, TONE.ivory, 0.05, h + 0.025, 0.03, new THREE.Euler(0, 0.1, 0));
      fanous(kit, -0.36, h, 0, 0.42, TONE.warm);
      kit.lamp(TONE.warm, 3, 0.7, -0.3, h + 0.4, -0.2);
      kit.shadow(w * 1.4, d * 2, 0, 0, 0);
    }),
    'palais.bench': (s) => divan(kit, s, VELVET, 0x1f4a6a, TONE.red),
    'palais.urn': (s) => {
      kit.prop('urn', M.urn, s.x, s.floor, s.z, 0.3, { size: [s.w, s.h, s.d] });
      kit.box(s.w * 0.94, 0.05, s.d * 0.94, MARBLE, 0xa89a88, s.x, s.floor, s.z);
      kit.shadow(1.3, 1.3, s.x, s.floor, s.z);
    },
    'palais.candelabra': (s) => within(kit, s, (w, d, h) => {
      kit.prop('candle-stand', M['candle-stand'], 0, 0, 0, 0, { size: [w * 1.2, h, d * 0.95] });
      kit.lathe([[w / 2, 0], [w / 2, 0.02], [0.03, 0.05]], GOLD, TONE.gold, 0, 0, 0, 18);
      for (const x of [-0.46, -0.24, 0, 0.24, 0.46]) candle(kit, x * w * 1.05, h - (Math.abs(x) > 0.1 ? 0.04 : 0.01), 0, 0.11);
      kit.glow('halo', 1.7, TONE.candle, 0.42, 0, h + 0.15, 0);
      kit.lamp(TONE.candle, 4.6, 1.3, 0, h + 0.25, 0.2);
      kit.shadow(0.9, 0.9, 0, 0, 0);
    }),
    'palais.sideboard': (s) => within(kit, s, (w, d, h) => {
      kit.box(w - 0.04, h - 0.1, d - 0.04, CEDAR, 0xffffff, 0, 0.05, 0);
      kit.box(w, 0.05, d, { ...MARBLE, metres: 3 }, 0x9c7a5c, 0, h - 0.05, 0, undefined, 0.015);
      kit.box(w, 0.05, d, GOLD, TONE.gold, 0, 0, 0);
      kit.prop('ice-bucket', M['ice-bucket'], -0.75, h, 0, 2);
      kit.prop('bottles', M.bottles, -0.35, h, 0.05, 0.4, { scale: 0.85 });
      for (const x of [0, 0.12, 0.24]) for (const z of [-0.08, 0.06]) wineGlass(kit, x, h, z, 0xe0a040);
      kit.prop('roses', M.roses, 0.72, h, 0, 0, { scale: 0.7 });
      kit.lamp(TONE.warm, 2.4, 0.5, 0, h + 0.5, -0.3);
      kit.shadow(w + 0.5, d + 0.5, 0, 0, 0);
    }),
    'palais.cakeTrolley': (s) => within(kit, s, (w, d, h) => {
      for (const y of [0.2, h - 0.03]) kit.box(w, 0.03, d, WOOD, TONE.walnut, 0, y, 0, undefined, 0.012);
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        kit.rod([x * (w / 2 - 0.03), 0.05, z * (d / 2 - 0.03)], [x * (w / 2 - 0.03), h - 0.01, z * (d / 2 - 0.03)], 0.014, GOLD, TONE.gold);
        kit.lathe([[0.015, -0.014], [0.05, -0.012], [0.05, 0.012], [0.015, 0.014]], GOLD, TONE.gold, x * (w / 2 - 0.03), 0.05, z * (d / 2 - 0.03), 12, new THREE.Euler(0, 0, Math.PI / 2));
      }
      kit.lathe([[0, 0], [0.2, 0], [0.22, 0.015], [0, 0.015]], GOLD, TONE.gold, 0, h, 0, 22);
      kit.prop('cake', M.cake, 0, h + 0.015, 0, 0.6);
      for (let i = 0; i < 5; i++) candle(kit, Math.sin(i * 1.257) * 0.09, h + 0.235, Math.cos(i * 1.257) * 0.09, 0.07, 0.006);
      for (let i = 0; i < 4; i++) plate(kit, 0, 0.23 + i * 0.012, 0);
      kit.glow('halo', 0.9, TONE.candle, 0.3, 0, h + 0.35, 0);
      kit.lamp(TONE.candle, 2.6, 0.6, 0, h + 0.5, 0);
      kit.shadow(w * 1.6, d * 1.5, 0, 0, 0);
    }),
    'palais.banquette': (s) => divan(kit, s, LEATHER, TONE.wine, 0x1f4a6a),
    'palais.stool': (s) => pouf(kit, s, 0x8a4a2a),
    'palais.column': (s) => column(kit, s, 0xb04a34, 0),
    'palais.bar': (s) => bar(kit, s, 0x7c1424),
    'palais.barShelf': (s) => barShelf(kit, s, 0xffa040),
    'palais.barStool': (s) => stoolHigh(kit, s, TONE.red),
    'palais.divan': (s) => divan(kit, s, VELVET, 0x9a2a20, 0x1f6a5a),
    'palais.trayTable': (s) => trayTable(kit, s),
    'palais.fountain': (s) => within(kit, s, (w, d, h) => {
      kit.box(w, h * 0.55, d, { ...TILE, metres: 0.6 }, 0xffffff, 0, 0, 0);
      kit.box(w, 0.06, d, MARBLE, 0xe0d0b8, 0, h * 0.55, 0, undefined, 0.02);
      kit.box(w - 0.24, 0.02, d - 0.24, { layer: 'plain', gloss: 1, glow: 0.35 }, 0x2fa8b8, 0, h * 0.55 + 0.05, 0);
      kit.lathe([[0.16, 0], [0.08, 0.05], [0.07, 0.14], [0.36, 0.24], [0.4, 0.28], [0.35, 0.28], [0, 0.22]], MARBLE, 0xf0e4d0, 0, h * 0.55 + 0.05, 0, 20);
      kit.lathe([[0.3, 0.27], [0, 0.27]], { layer: 'plain', gloss: 1, glow: 0.35 }, 0x2fa8b8, 0, h * 0.55 + 0.05, 0, 16);
      for (let i = 0; i < 8; i++) {
        const [a, r] = [(i * Math.PI) / 4, 0.42];
        kit.glass(new THREE.CylinderGeometry(0.008, 0.02, 0.24, 5, 1, true), 0xbfeaff, Math.sin(a) * r, h * 0.55 + 0.19, Math.cos(a) * r);
      }
      kit.lamp(0x58d8e8, 3.4, 0.9, 0, h + 0.3, -0.4);
      kit.shadow(w * 1.3, d * 1.3, 0, 0, 0);
    }),
  };
}

export function buildPalais(kit: RoomKit): void {
  const inner = kit.lite ? null : F.dining;
  const great = kit.lite ? null : F.hall;
  kit.zone('courtyard', 0, () => courtyard(kit));
  kit.zone('dining', inner, () => dining(kit));
  kit.zone('hall', great, () => hall(kit));
  steps(kit);
  const build = furniture(kit);
  for (const s of PALAIS_SOLIDS) {
    const make = build[s.key];
    if (!make) throw new Error(`nothing is drawn for ${s.key}`);
    if (s.z > 8) kit.zone('courtyard', 0, () => make(s));
    else if (s.z > -5.2) kit.zone('dining', inner, () => make(s));
    else kit.zone('hall', great, () => make(s));
    if (s.key.startsWith('palais.wall')) kit.block(s.x - s.w / 2, s.x + s.w / 2, s.floor, s.floor + s.h, s.z - s.d / 2, s.z + s.d / 2);
  }
  // What the walls leave open over the doors, and the roofs.
  kit.block(-PALAIS_DOOR.x, PALAIS_DOOR.x, PALAIS_DOOR.height + 0.3, 9, 8, 9);
  kit.block(-PALAIS_ARCH.x, PALAIS_ARCH.x, PALAIS_ARCH.height + 0.3, 9, -5.6, -5);
  kit.block(-8, 8, H.dining, 9, -5, 8);
}

// What light there is without the lamps: the night over the yard, the glow of the rooms within.
export function palaisAmbient(_x: number, y: number, z: number): readonly [number, number, number] {
  if (z > 8.5) return y > 0 ? [0.035, 0.045, 0.1] : [0.02, 0.03, 0.07];
  if (z > -5.3) return [0.1, 0.055, 0.035];
  return [0.17, 0.105, 0.055];
}
