import type { TimeOfDay } from '@lodgy/shared';
import type { Look } from './conditions';

// The souk's night is the deep blue of dusk, so that roofs and the minaret still stand against the sky.
export function soukLook(look: Look, timeOfDay: TimeOfDay): Look {
  if (timeOfDay !== 'night') return look;
  return { ...look, sky: 0x27457f, sunColour: 0x6f8cff, sunIntensity: 0.3, ambient: 0.3, environmentIntensity: 0.15, hdriBackground: false, exposure: 0.85, playerLights: false, fog: { colour: 0x233a6c, near: 70, far: 420 } };
}
