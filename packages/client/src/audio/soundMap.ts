import type { EventMessage } from '@lodgy/shared';

export type SoundName = 'impact' | 'hookAttach' | 'pickup' | 'use' | 'coin' | 'purchase' | 'hurt' | 'downed' | 'revive' | 'checkpoint' | 'vehicleLost' | 'click' | 'win' | 'beat' | 'honk' | 'splash' | 'alarm' | 'chime' | 'whoosh' | 'laugh' | 'shutter' | 'fanfare' | 'ballDrop' | 'oranges' | 'door' | 'crack' | 'aie' | 'thunder' | 'cluck' | 'clap' | 'boo' | 'roller' | 'rumble' | 'burner' | 'trainDoors' | 'phoneBuzz';
// 'crowd' has no file: it is synthesised.
export type LoopName = 'engine' | 'winch' | 'rain' | 'crowd' | 'traffic' | 'dinnerMusic' | 'finaleMusic' | 'casinoMusic' | 'wheel' | 'roofRain' | 'mumble' | 'massageSoft' | 'massageDrums' | 'trolleyRoll' | 'beltHum' | 'wind' | 'jetHum' | 'trainRoll' | 'suitcaseWheels' | 'streetPiano' | 'metro1' | 'metro2' | 'metro3' | 'metro4' | 'metro5';

// A Record, so that a new loop cannot be left out of what a hidden tab silences.
const EVERY_LOOP: Record<LoopName, true> = { engine: true, winch: true, rain: true, crowd: true, traffic: true, dinnerMusic: true, finaleMusic: true, casinoMusic: true, wheel: true, roofRain: true, mumble: true, massageSoft: true, massageDrums: true, trolleyRoll: true, beltHum: true, wind: true, jetHum: true, trainRoll: true, suitcaseWheels: true, streetPiano: true, metro1: true, metro2: true, metro3: true, metro4: true, metro5: true };
export const LOOPS = Object.keys(EVERY_LOOP) as readonly LoopName[];

// Absolute paths under public/; null means no file, and the sound is skipped.
export const SOUND_FILES: Record<SoundName | Exclude<LoopName, 'crowd'>, string | null> = {
  impact: '/sounds/impact.mp3',
  hookAttach: '/sounds/hook.mp3',
  pickup: '/sounds/pickup.mp3',
  use: '/sounds/use.mp3',
  coin: '/sounds/coin.mp3',
  purchase: '/sounds/purchase.mp3',
  hurt: '/sounds/hurt.mp3',
  downed: '/sounds/downed.mp3',
  revive: '/sounds/revive.mp3',
  checkpoint: '/sounds/checkpoint.mp3',
  vehicleLost: '/sounds/vehicleLost.mp3',
  click: '/sounds/click.mp3',
  win: '/sounds/win.mp3',
  // Made in synth.ts.
  beat: null,
  honk: null,
  splash: null,
  alarm: null,
  chime: null,
  whoosh: null,
  laugh: null,
  shutter: null,
  fanfare: null,
  ballDrop: null,
  wheel: null,
  oranges: null,
  door: null,
  roofRain: null,
  mumble: null,
  crack: null,
  aie: null,
  thunder: null,
  cluck: null,
  clap: null,
  trolleyRoll: null,
  beltHum: null,
  roller: null,
  rumble: null,
  boo: null,
  burner: null,
  wind: null,
  trainDoors: null,
  phoneBuzz: null,
  jetHum: null,
  trainRoll: null,
  suitcaseWheels: null,
  streetPiano: null,
  metro1: null,
  metro2: null,
  metro3: null,
  metro4: null,
  metro5: null,
  massageSoft: null,
  massageDrums: null,
  dinnerMusic: null,
  finaleMusic: null,
  casinoMusic: null,
  engine: '/sounds/engine.wav',
  winch: '/sounds/winch.wav',
  rain: '/sounds/rain.wav',
  // The nearest of the quarter's vehicles.
  traffic: '/sounds/engine.wav',
};

const SOUND_OF_EVENT: Record<EventMessage['kind'], SoundName | null> = {
  spot: null,
  // Seen, not heard: its thunder follows.
  lightning: null,
  thunder: 'thunder',
  bread: 'pickup',
  chickens: 'cluck',
  tourists: 'aie',
  taxi: 'door',
  clap: 'clap',
  boo: 'boo',
  burner: 'burner',
  horn: 'honk',
  cloth: 'whoosh',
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
  win: 'coin',
};

// Events whose sound plays quieter than full.
const VOLUME_OF_EVENT: Partial<Record<EventMessage['kind'], number>> = { goatHit: 0.5, scooterHit: 0.5, shot: 0.4, honk: 0.5 };

const ALWAYS_FLAT: ReadonlySet<SoundName> = new Set(['coin', 'purchase', 'click', 'win']);

// The sound for a server event, and whether it plays at a place; the local player's own events and events without a position are heard flat.
export function soundFor(event: Pick<EventMessage, 'kind' | 'playerId' | 'pos'>, localId: string): { kind: SoundName; positional: boolean; volume?: number } | null {
  const kind = SOUND_OF_EVENT[event.kind];
  if (kind === null) return null;
  const positional = !ALWAYS_FLAT.has(kind) && event.playerId !== localId && event.pos !== undefined;
  const volume = VOLUME_OF_EVENT[event.kind];
  return volume === undefined ? { kind, positional } : { kind, positional, volume };
}

export interface MuteKeyEvent {
  code: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

// M toggles mute, except while typing in a field or with a shortcut modifier held.
export const isMuteKey = (event: MuteKeyEvent, targetTag: string | null): boolean =>
  event.code === 'KeyM' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !['INPUT', 'SELECT', 'TEXTAREA'].includes(targetTag?.toUpperCase() ?? '');
