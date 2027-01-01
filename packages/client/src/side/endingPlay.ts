import type { LoopName, SoundName } from '../audio/soundMap';
import type { Heard } from './endingHeard';

export interface EndingSounds {
  play(name: SoundName): void;
  loop(name: LoopName, on: boolean, params?: { rate?: number; volume?: number }): void;
}

export function playHeard(sounds: EndingSounds, { once, loops }: Heard): void {
  for (const name of once) sounds.play(name);
  for (const [name, state] of Object.entries(loops)) sounds.loop(name as LoopName, state.on, state);
}
