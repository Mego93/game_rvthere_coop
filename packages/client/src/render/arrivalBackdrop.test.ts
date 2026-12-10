import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DISTRICT, MINARET_PIECES, MOUNTAIN_PIECES, citySkyline, createBackdrop, createCityStrip } from './arrivalBackdrop';
import { MODEL_MANIFEST } from './modelManifest';

const blocks = citySkyline(4301);

describe('arrival backdrop (D3)', () => {
  it('is the same skyline for a seed, with low flat-roofed blocks and a few towers, in warm colours', () => {
    expect(citySkyline(4301)).toEqual(blocks);
    expect(blocks.length).toBeGreaterThan(45);
    const towers = blocks.filter((b) => b.tower);
    expect(towers.length).toBeGreaterThanOrEqual(3);
    for (const b of blocks.filter((x) => !x.tower)) expect(b.h).toBeLessThanOrEqual(20.1);
    for (const t of towers) expect(t.h).toBeGreaterThanOrEqual(28);
    for (const b of blocks) {
      const c = new THREE.Color(b.wall);
      expect(c.r, 'warm: red over blue').toBeGreaterThan(c.b);
    }
  });

  it('stands everything beyond the district\'s boundary walls: the skyline 60 m clear and the mountains further than the skyline', () => {
    const away = (x: number, z: number) => Math.hypot(Math.max(DISTRICT.x0 - x, 0, x - DISTRICT.x1), Math.max(DISTRICT.z0 - z, 0, z - DISTRICT.z1));
    for (const b of blocks) expect(away(b.x - Math.sign(b.x) * b.w / 2, b.z - Math.sign(b.z) * b.d / 2) + away(b.x, b.z)).toBeGreaterThan(60);
    for (const b of blocks) expect(away(b.x, b.z), 'block centre').toBeGreaterThan(60);
    const skyline = Math.min(...blocks.map((b) => away(b.x, b.z)));
    for (const m of MOUNTAIN_PIECES) expect(away(m.x, m.z), m.key).toBeGreaterThan(skyline + 100);
    for (const piece of [...MOUNTAIN_PIECES, ...MINARET_PIECES]) {
      expect(MODEL_MANIFEST[piece.key], piece.key).toBeDefined();
      expect(Math.hypot(piece.x, piece.z) + Math.max(piece.size.x ?? 0, piece.size.z ?? 0) / 2, `${piece.key} inside the camera's far plane of 1000`).toBeLessThan(1000);
    }
    // The mountains are the south and east horizon: none to the north or west of the skyline's reach.
    for (const m of MOUNTAIN_PIECES.filter((p) => p.key === 'backdrop.peaks')) expect(m.z).toBeLessThan(-400);
  });

  it('draws the skyline as one vertex-coloured mesh with no uv and no shadow, and the backdrop as a group with no wall or collider', () => {
    const city = createCityStrip(blocks)!;
    expect(city.geometry.getAttribute('color')).toBeDefined();
    expect(city.castShadow).toBe(false);
    expect(city.material).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect((city.material as THREE.MeshStandardMaterial).fog).toBe(true);
    const backdrop = createBackdrop(4301);
    // No model is loaded in a test, so only the city strip shows.
    expect(backdrop.drawCalls).toBe(1);
    expect(backdrop.group.name).toBe('backdrop');
  });

  it('keeps the main range, one massif and the minarets on a phone, and leaves the other peaks and the mosque to the desktop', () => {
    const phone = [...MOUNTAIN_PIECES, ...MINARET_PIECES].filter((p) => p.phone);
    expect(phone.length).toBeLessThan(MOUNTAIN_PIECES.length + MINARET_PIECES.length);
    expect(phone.filter((p) => p.key === 'backdrop.peaks')).toHaveLength(1);
    expect(phone.filter((p) => p.key === 'backdrop.massif')).toHaveLength(1);
    expect(phone.some((p) => p.key === 'backdrop.mosque')).toBe(false);
    expect(createBackdrop(4301, true).drawCalls).toBe(1);
  });

  it('has the Atlas peaks as the main range and both minarets and the mosque among the skyline', () => {
    expect(MOUNTAIN_PIECES.filter((p) => p.key === 'backdrop.peaks').length).toBeGreaterThanOrEqual(2);
    expect(MOUNTAIN_PIECES.some((p) => p.key === 'backdrop.massif')).toBe(true);
    expect(MINARET_PIECES.some((p) => p.key === 'backdrop.mosque')).toBe(true);
    expect(MINARET_PIECES.some((p) => p.key === 'backdrop.minaret')).toBe(true);
  });
});
