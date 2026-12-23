import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { backdropShade, createStageBackdrop, newShade } from './backdrop';
import { conditionsLook } from './conditions';

const shade = (time: Parameters<typeof conditionsLook>[0], weather: Parameters<typeof conditionsLook>[1]) => backdropShade(conditionsLook(time, weather), newShade());
const light = (c: THREE.Color) => c.r + c.g + c.b;

describe('the horizon follows the look', () => {
  it('is drawn as painted on a clear midday', () => {
    const s = shade('midday', 'clear');
    expect(s.tint.r).toBeCloseTo(1);
    expect(s.tint.b).toBeCloseTo(1);
    expect([s.haze, s.opacity]).toEqual([0, 1]);
  });

  it('darkens at night', () => {
    expect(light(shade('night', 'clear').tint)).toBeLessThan(0.4);
    expect(light(shade('dawn', 'clear').tint)).toBeLessThan(light(shade('midday', 'clear').tint));
  });

  it('goes towards the fog in rain and nearly disappears into it in a sandstorm', () => {
    const rain = shade('midday', 'rain');
    expect(rain.haze).toBeGreaterThan(0.6);
    expect(rain.fog.getHex()).toBe(new THREE.Color(conditionsLook('midday', 'rain').fog.colour).getHex());
    const sand = shade('midday', 'sandstorm');
    expect(sand.haze).toBe(1);
    expect(sand.opacity).toBeLessThan(0.25);
  });

  it('eases towards a new look without making new colours', () => {
    const backdrop = createStageBackdrop('desert');
    backdrop.update(conditionsLook('midday', 'clear'), 0.016);
    const { uTint, uHaze } = backdrop.uniforms;
    const tint = uTint.value;
    backdrop.update(conditionsLook('midday', 'rain'), 0.1);
    expect(uHaze.value).toBeGreaterThan(0);
    expect(uHaze.value).toBeLessThan(shade('midday', 'rain').haze);
    for (let i = 0; i < 100; i++) backdrop.update(conditionsLook('midday', 'rain'), 0.1);
    expect(uHaze.value).toBeCloseTo(shade('midday', 'rain').haze);
    expect(uTint.value).toBe(tint);
    backdrop.dispose();
  });
});
