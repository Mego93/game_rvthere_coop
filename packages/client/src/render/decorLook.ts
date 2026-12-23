// How a piece of scenery is drawn: what sways, what takes the ground's tint and where its far version takes over.
export const FADE_DISTANCE = { desktop: 60, light: 35 } as const;
// m, the two versions share this much on each side of the switch, dithered into each other.
export const FADE_HALF_WIDTH = 1.5;

export const fadeDistance = ({ touch, softwareGl }: { touch: boolean; softwareGl: boolean }): number => (touch || softwareGl ? FADE_DISTANCE.light : FADE_DISTANCE.desktop);

export type DecorKind = 'plant' | 'rock';

const PLANT = /^decor\.(palm|cactus|scrub|bush|grass|crop|tree|pine|broadleaf|agave)/;
const ROCK = /^decor\.(rock|stone|cliff|mountains)/;

export const decorKind = (key: string): DecorKind | null => (PLANT.test(key) ? 'plant' : ROCK.test(key) ? 'rock' : null);

// m, how far a plant's top moves in the wind; a cactus is stiff.
export const swayReach = (key: string): number => (decorKind(key) !== 'plant' || key.startsWith('decor.cactus') ? 0 : /palm|tree|pine|broadleaf/.test(key) ? 0.12 : 0.04);

const GROUND: Record<string, number> = { valley: 0x8fbf5f, mountain: 0x9b8f80, city: 0xc9b39a, airport: 0xc9b39a };
const SAND = 0xd9b382;
const STRENGTH = 0.3;

// Field crops are lifted to green instead: their models are a dry brown.
export const CROP_TINT: readonly [number, number, number] = [1.05, 1.7, 0.75];

// A material colour: white pulled towards the colour of the course's ground, so models from different authors look like one place.
export function decorTint(theme: string | undefined): number {
  const ground = (theme === undefined ? undefined : GROUND[theme]) ?? SAND;
  return [16, 8, 0].reduce((out, shift) => out | (Math.round(255 + (((ground >> shift) & 0xff) - 255) * STRENGTH) << shift), 0);
}
