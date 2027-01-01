import { EVENT_KINDS, type EventMessage } from '@lodgy/shared';
import { expect, test } from 'vitest';
import { LOOPS, SOUND_FILES, isMuteKey, soundFor } from './soundMap';

const POS = { x: 1, y: 2, z: 3 };
const event = (kind: EventMessage['kind'], extra: Partial<EventMessage> = {}) => ({ kind, ...extra });

test('E4: every row of the table maps to its sound', () => {
  const expected: Record<string, string | null> = {
    impact: 'impact',
    checkpoint: 'checkpoint',
    vehicleLost: 'vehicleLost',
    pickup: 'pickup',
    buy: 'purchase',
    use: 'use',
    hookAttach: 'hookAttach',
    hookDetach: 'hookAttach',
    coin: 'coin',
    hurt: 'hurt',
    downed: 'downed',
    revive: 'revive',
    respawn: null,
    goatHit: 'impact',
    scooterHit: 'impact',
    outOfBounds: null,
    eat: 'use',
    shot: 'impact',
    stab: null,
    spot: null,
    bread: 'pickup',
    chickens: 'cluck',
    tourists: 'aie',
    taxi: 'door',
    clap: 'clap',
    boo: 'boo',
    burner: 'burner',
    horn: 'honk',
    cloth: 'whoosh',
    golfLand: null,
    golfEnd: null,
    sellerOffer: null,
    sellerGone: null,
    sellerHostile: 'hurt',
    knock: 'alarm',
    honk: 'honk',
    invited: 'chime',
    tipPaid: 'purchase',
    tipDodged: 'whoosh',
    laugh: 'laugh',
    flash: 'shutter',
    cake: 'fanfare',
    ballDrop: 'ballDrop',
    lightning: null,
    thunder: 'thunder',
    win: 'coin',
  };
  for (const kind of EVENT_KINDS) expect(soundFor(event(kind, { pos: POS, playerId: 'other' }), 'me')?.kind ?? null, kind).toBe(expected[kind]);
});

test('E4: a remote event with a position is positional; a local one or one without a position is not', () => {
  expect(soundFor(event('hurt', { pos: POS, playerId: 'other' }), 'me')).toEqual({ kind: 'hurt', positional: true });
  expect(soundFor(event('hurt', { pos: POS, playerId: 'me' }), 'me')).toEqual({ kind: 'hurt', positional: false });
  expect(soundFor(event('impact', { pos: POS }), 'me')).toEqual({ kind: 'impact', positional: true });
  expect(soundFor(event('hurt', { playerId: 'other' }), 'me')).toEqual({ kind: 'hurt', positional: false });
});

test('step 39: a shot reuses the impact sound, quiet, at the place it was fired for everyone but the shooter', () => {
  expect(soundFor(event('shot', { pos: POS, playerId: 'other' }), 'me')).toEqual({ kind: 'impact', positional: true, volume: 0.4 });
  expect(soundFor(event('shot', { pos: POS, playerId: 'me' }), 'me')).toEqual({ kind: 'impact', positional: false, volume: 0.4 });
});

test('E4: coin and purchase are never positional', () => {
  expect(soundFor(event('coin', { pos: POS, playerId: 'other' }), 'me')?.positional).toBe(false);
  expect(soundFor(event('buy', { pos: POS, playerId: 'other' }), 'me')?.positional).toBe(false);
});

test('every sound has a file path under /sounds/', () => {
  for (const url of Object.values(SOUND_FILES).filter((u) => u !== null)) expect(url).toMatch(/^\/sounds\/[A-Za-z]+\.(mp3|wav)$/);
});

test('R10: M toggles mute unless typing or a modifier is held', () => {
  const key = { code: 'KeyM', repeat: false, ctrlKey: false, metaKey: false, altKey: false };
  expect(isMuteKey(key, 'BODY')).toBe(true);
  expect(isMuteKey(key, null)).toBe(true);
  for (const tag of ['INPUT', 'SELECT', 'TEXTAREA']) expect(isMuteKey(key, tag)).toBe(false);
  expect(isMuteKey({ ...key, ctrlKey: true }, 'BODY')).toBe(false);
  expect(isMuteKey({ ...key, metaKey: true }, 'BODY')).toBe(false);
  expect(isMuteKey({ ...key, altKey: true }, 'BODY')).toBe(false);
  expect(isMuteKey({ ...key, repeat: true }, 'BODY')).toBe(false);
  expect(isMuteKey({ ...key, code: 'KeyN' }, 'BODY')).toBe(false);
});

test('T9: a goat or scooter hit plays the impact sound at half volume, at its place for others', () => {
  for (const kind of ['goatHit', 'scooterHit'] as const) {
    expect(soundFor(event(kind, { pos: POS }), 'me')).toEqual({ kind: 'impact', positional: true, volume: 0.5 });
    expect(soundFor(event(kind), 'me')).toEqual({ kind: 'impact', positional: false, volume: 0.5 });
  }
});

test('a knock sets off the alarm and traffic honks, each at its place', () => {
  expect(soundFor({ kind: 'knock', pos: { x: 0, y: 0, z: 0 } }, 'p1')).toEqual({ kind: 'alarm', positional: true });
  expect(soundFor({ kind: 'honk', pos: { x: 0, y: 0, z: 0 } }, 'p1')).toMatchObject({ kind: 'honk', positional: true });
});

test('a hidden tab silences every loop of the ending, the trolley and the balloon', () => {
  for (const name of ['jetHum', 'trainRoll', 'suitcaseWheels', 'streetPiano', 'metro1', 'metro2', 'metro3', 'metro4', 'metro5', 'wind', 'trolleyRoll', 'engine'] as const) expect(LOOPS).toContain(name);
});
