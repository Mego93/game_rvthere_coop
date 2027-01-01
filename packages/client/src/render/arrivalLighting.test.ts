import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyConditions, conditionsLook } from './conditions';
import { SKY_FILES, skyFor } from './environment';
import { ARRIVAL_SUN_BOOST, WARM_HEMISPHERE_SKY, arrivalLook, arrivalSkyTime, signsLit, warmHemisphere, sunShines } from './arrivalLighting';

describe('arrival lighting', () => {
  it('gives a clear day a slightly stronger, warmer sun and a warm haze, and a night nothing', () => {
    const plain = conditionsLook('midday', 'clear');
    const warm = arrivalLook(plain, 'midday');
    expect(warm.sunIntensity).toBeCloseTo(plain.sunIntensity * ARRIVAL_SUN_BOOST, 9);
    expect(ARRIVAL_SUN_BOOST).toBeGreaterThan(1);
    expect(ARRIVAL_SUN_BOOST).toBeLessThanOrEqual(1.25);
    expect(warm.sunColour).not.toBe(plain.sunColour);
    expect(warm.fog.colour).not.toBe(plain.fog.colour);
    expect(warm.fog.far).toBe(plain.fog.far);
    const night = conditionsLook('night', 'clear');
    expect(arrivalLook(night, 'night')).toBe(night);
  });

  it('leaves rain and a sandstorm as the story weather made them', () => {
    for (const weather of ['rain', 'sandstorm'] as const) {
      const look = conditionsLook('midday', weather);
      expect(arrivalLook(look, 'midday')).toBe(look);
    }
  });

  it('uses the clear sunny sky by day, the overcast one for rain, and each time its own otherwise', () => {
    expect(SKY_FILES[skyFor(arrivalSkyTime('midday'), 'clear')]).toBe('qwantani_sunset_puresky_1k.hdr');
    expect(skyFor(arrivalSkyTime('midday'), 'rain')).toBe('overcast');
    expect(skyFor(arrivalSkyTime('midday'), 'sandstorm')).toBe('overcast');
    for (const time of ['dawn', 'sunset', 'night'] as const) expect(arrivalSkyTime(time)).toBe(time);
  });

  it('warms the hemisphere light the scene was given', () => {
    const scene = new THREE.Scene();
    applyConditions(scene, conditionsLook('midday', 'clear'), false, { x: 1, y: 1, z: 2 });
    expect(warmHemisphere(scene)).toBe(true);
    const hemisphere = scene.children.find((c) => (c as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight;
    expect(hemisphere.color.getHex()).toBe(WARM_HEMISPHERE_SKY);
    expect(warmHemisphere(new THREE.Scene())).toBe(false);
  });

  it('lights the signs at dusk and night on a desktop only', () => {
    expect(signsLit('sunset', false)).toBe(true);
    expect(signsLit('night', false)).toBe(true);
    expect(signsLit('midday', false)).toBe(false);
    expect(signsLit('dawn', false)).toBe(false);
    expect(signsLit('night', true)).toBe(false);
    expect(signsLit(undefined, false)).toBe(false);
  });
});

describe('the sun on the terminal', () => {
  it('lays no patches and leaves the eave dim at night or in rain', () => {
    for (const time of ['dawn', 'midday', 'sunset'] as const) expect(sunShines(time, 'clear'), time).toBe(true);
    for (const weather of ['clear', 'rain', 'sandstorm'] as const) expect(sunShines('night', weather)).toBe(false);
    for (const time of ['dawn', 'midday', 'sunset'] as const) for (const weather of ['rain', 'sandstorm'] as const) expect(sunShines(time, weather), `${time} ${weather}`).toBe(false);
  });
});
