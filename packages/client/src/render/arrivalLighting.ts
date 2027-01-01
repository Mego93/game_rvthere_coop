import type { TimeOfDay, Weather } from '@lodgy/shared';
import * as THREE from 'three';
import { mixColour, type Look } from './conditions';

// A slightly stronger sun, a warm hemisphere and a warm haze for the arrival's clear days.
export const ARRIVAL_SUN_BOOST = 1.15;
export const WARM_HEMISPHERE_SKY = 0xfff4e4;
const WARM_HEMISPHERE_GROUND = 0x8f7f6a;
const WARM_SUN = 0xffe2b4;
const WARM_HAZE = 0xf1dcc0;

// The look with a warmer, stronger sun and a haze in the fog. Rain, a sandstorm and the night keep the look the weather and the time gave them.
export function arrivalLook(look: Look, timeOfDay: TimeOfDay): Look {
  if (timeOfDay === 'night' || look.rain || !look.hdriBackground) return look;
  return {
    ...look,
    sunIntensity: look.sunIntensity * ARRIVAL_SUN_BOOST,
    sunColour: mixColour(look.sunColour, WARM_SUN, 0.25),
    fog: { ...look.fog, colour: mixColour(look.fog.colour, WARM_HAZE, 0.5), near: Math.min(look.fog.near, 120) },
  };
}

// The time of day whose sky file to show: midday takes the clear blue sky with its warm horizon (the file named for the sunset) instead of the partly cloudy one. Rain still picks the overcast sky, whatever the time. The light still comes from the time of day itself: the sunset file's glow would turn the ground orange.
export function arrivalSkyTime(timeOfDay: TimeOfDay): TimeOfDay {
  return timeOfDay === 'midday' ? 'sunset' : timeOfDay;
}

// Sets the hemisphere light's sky and ground colours warm; false when the scene has none.
export function warmHemisphere(scene: THREE.Scene): boolean {
  const light = scene.children.find((child) => (child as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight | undefined;
  if (!light) return false;
  light.color.setHex(WARM_HEMISPHERE_SKY);
  light.groundColor.setHex(WARM_HEMISPHERE_GROUND);
  return true;
}

// No sun falls through the lattice at night, in rain or in a sandstorm: no patches on the floor, and the white canopy is left dim.
export const sunShines = (timeOfDay: TimeOfDay, weather: Weather): boolean => timeOfDay !== 'night' && weather === 'clear';

// Lit signs and glowing lamps: desktop only, at dusk and at night.
export function signsLit(timeOfDay: TimeOfDay | undefined, phone: boolean): boolean {
  return !phone && (timeOfDay === 'sunset' || timeOfDay === 'night');
}
