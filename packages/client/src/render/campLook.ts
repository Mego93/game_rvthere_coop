import type { TimeOfDay } from '@lodgy/shared';
import { conditionsLook, type Look } from './conditions';

// Rain and clouds bring the fog this near; the night sky's stars go out with it.
export const CAMP_RAIN_FOG = 230;

// The desert camp's night is a clear one under a bright moon: blue all round, light enough to see faces and paths by, so that the lamps read warm against it.
export function campLook(look: Look, timeOfDay: TimeOfDay): Look {
  if (timeOfDay !== 'night') return look;
  // The weather keeps its own share of the moon.
  const moon = look.sunIntensity / conditionsLook('night', 'clear').sunIntensity;
  const night: Look = { ...look, sunColour: 0xa9c0ff, sunIntensity: 1.5 * moon, ambient: 0.75, environmentIntensity: 0.5, exposure: 0.95, hdriBackground: false };
  // A sandstorm keeps its own sky and fog.
  if (!look.hdriBackground) return { ...night, sky: look.sky };
  return look.rain
    ? { ...night, sky: 0x1c2740, ambient: 0.6, exposure: 0.85, fog: { colour: 0x1c2740, near: 40, far: CAMP_RAIN_FOG } }
    : { ...night, sky: 0x24386b, fog: { colour: 0x2b3f70, near: 70, far: 460 } };
}
