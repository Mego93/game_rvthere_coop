import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createDawnSky, dawnAt, dawnLook, sunElevation } from './dawnSky';

const light = (hex: number) => {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
};
const steps = Array.from({ length: 41 }, (_, i) => i / 40);

describe('the dawn', () => {
  it('has a finite look all the way, growing only brighter', () => {
    let before = { sun: 0, sky: 0, ambient: 0 };
    for (const d of steps) {
      const look = dawnLook(d);
      for (const v of [look.sunIntensity, look.ambient, look.exposure, look.fog.near, look.fog.far, look.sunDirection.x, look.sunDirection.y, look.sunDirection.z, look.environmentIntensity]) expect(Number.isFinite(v)).toBe(true);
      expect(look.fog.far).toBeLessThan(1001);
      expect(Math.hypot(look.sunDirection.x, look.sunDirection.y, look.sunDirection.z)).toBeCloseTo(1, 5);
      expect(look.sunDirection.y).toBeGreaterThan(0);
      const now = { sun: look.sunIntensity * light(look.sunColour), sky: light(look.fog.colour), ambient: look.ambient };
      expect(now.sun).toBeGreaterThanOrEqual(before.sun - 1e-3);
      expect(now.sky).toBeGreaterThanOrEqual(before.sky - 1e-3);
      expect(now.ambient).toBeGreaterThanOrEqual(before.ambient);
      before = now;
    }
  });

  it('brings the sun from under the horizon, which it touches at 0.45, to well over the ridge', () => {
    expect(sunElevation(0)).toBeLessThan(0);
    expect(sunElevation(0.45)).toBeGreaterThan(0.04);
    expect(sunElevation(0.45)).toBeLessThan(0.09);
    expect(sunElevation(1)).toBeGreaterThan(0.18);
  });

  it('fills in enough that dark clothes and faces read on a phone', () => {
    expect(dawnLook(0).ambient).toBeGreaterThanOrEqual(1.4);
    expect(dawnLook(0.6).ambient).toBeGreaterThanOrEqual(1.8);
  });

  it('follows the flight', () => {
    expect(dawnAt('takeoff', 0)).toBe(0);
    expect(dawnAt('takeoff', 30)).toBeCloseTo(0.45);
    expect(dawnAt('stop4', 70)).toBeCloseTo(0.8);
    expect(dawnAt('stop4', 90)).toBeCloseTo(0.8);
    expect(dawnAt('sunrise', 45)).toBeCloseTo(1);
    expect(dawnAt('board', 3)).toBe(1);
    const parts = [['takeoff', 30], ['stop1', 70], ['ride1', 15], ['stop2', 70], ['ride2', 15], ['stop3', 70], ['ride3', 15], ['stop4', 70], ['sunrise', 45], ['board', 12]] as const;
    let last = 0;
    for (const [part, length] of parts) {
      for (let t = 0; t <= length; t += length / 5) {
        expect(dawnAt(part, t)).toBeGreaterThanOrEqual(last - 1e-9);
        last = dawnAt(part, t);
      }
    }
  });

  it('is drawn in two draws, fewer stars on phones, and freed', () => {
    const sky = createDawnSky(false);
    const lite = createDawnSky(true);
    expect(sky.group.children).toHaveLength(2);
    const stars = (s: typeof sky) => (s.group.children[1] as THREE.Points).geometry.getAttribute('position').count;
    expect(stars(lite)).toBeLessThan(stars(sky));
    sky.set(0.45, 3);
    const spy = vi.spyOn((sky.group.children[0] as THREE.Mesh).geometry, 'dispose');
    sky.dispose();
    expect(spy).toHaveBeenCalled();
  });
});
