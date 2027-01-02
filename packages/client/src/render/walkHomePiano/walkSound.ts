import { buzzSamples, doorSamples, pianoSamples, roomSamples, wheelSamples } from './walkSamples';
import { gamePiano, type WalkStage } from '@lodgy/shared';

// The walk's ears: Huu's notes, the game's own quiet piano, the suitcase's wheels, the phone and the door.

export interface WalkSoundState {
  speed: number;
  pianist: 'huu' | 'game';
  stage: WalkStage;
  t: number; // seconds since the street started
}

export interface WalkSound {
  // One of Huu's notes; strength 0 releases it. `when` is on the context's clock.
  strike(note: number, strength: number, when: number): void;
  update(state: WalkSoundState): void;
  buzz(): void;
  door(): void;
  setMuted(muted: boolean): void;
  // Makes the piano's samples ahead, a note at a time, so that the first key has no delay.
  prepare(): void;
  dispose(): void;
}

const MOST_VOICES = 24;
const LOWEST = 48;
const AHEAD = 0.5;
const FADE_IN = 12;
const SILENT: ReadonlySet<WalkStage> = new Set(['dark', 'words', 'done']);
// A sample every three semitones, pitched to the notes beside it.
const sampleOf = (note: number) => LOWEST + 3 * Math.round((note - LOWEST) / 3);

interface Voice {
  note: number;
  mine: boolean; // Huu's, not the game's piano
  released: boolean;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export function createWalkSound(context: BaseAudioContext, out: AudioNode, options: { me: 'huu' | 'friend' }): WalkSound {
  const rate = context.sampleRate;
  const near = options.me === 'huu';
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const gainAt = (value: number, to: AudioNode) => {
    const node = context.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const buffer = (samples: Float32Array) => {
    const made = context.createBuffer(1, samples.length, rate);
    made.getChannelData(0).set(samples);
    return made;
  };

  const muted = gainAt(1, out);
  const master = gainAt(1, muted);
  const room = context.createConvolver();
  room.buffer = buffer(roomSamples(rate, 1.8, rand));
  room.connect(master);
  const echo = gainAt(near ? 0.12 : 0.4, room);
  // A friend hears Huu from down the street: softer and darker.
  const huu = context.createGain();
  huu.gain.value = near ? 1 : 0.55;
  if (near) {
    huu.connect(master);
    huu.connect(echo);
  } else {
    const far = context.createBiquadFilter();
    far.type = 'lowpass';
    far.frequency.value = 1500;
    far.connect(master);
    far.connect(echo);
    huu.connect(far);
  }
  const own = gainAt(0, master);
  own.connect(gainAt(0.25, room));

  const samples = new Map<number, AudioBuffer>();
  const sample = (note: number) => {
    let made = samples.get(note);
    if (!made) samples.set(note, (made = buffer(pianoSamples(note, rate))));
    return made;
  };

  const voices: Voice[] = [];
  const drop = (voice: Voice, when: number) => {
    voice.released = true;
    voice.gain.gain.setTargetAtTime(0, when, 0.015);
    voice.source.stop(when + 0.08);
    voices.splice(voices.indexOf(voice), 1);
  };
  const release = (voice: Voice, when: number) => {
    voice.released = true;
    voice.gain.gain.setTargetAtTime(0, when, 0.09);
    voice.source.stop(when + 0.6);
  };
  const play = (note: number, strength: number, when: number, mine: boolean): Voice => {
    if (voices.length >= MOST_VOICES) drop(voices[0]!, context.currentTime);
    const source = context.createBufferSource();
    const gain = context.createGain();
    const base = sampleOf(note);
    source.buffer = sample(base);
    source.playbackRate.value = 2 ** ((note - base) / 12);
    gain.gain.setValueAtTime(0.5 * (strength / 127) ** 1.5, when);
    source.connect(gain);
    gain.connect(mine ? huu : own);
    source.start(when);
    const voice: Voice = { note, mine, released: false, source, gain };
    source.onended = () => {
      const at = voices.indexOf(voice);
      if (at >= 0) voices.splice(at, 1);
      gain.disconnect();
    };
    voices.push(voice);
    return voice;
  };

  let wheels: { source: AudioBufferSourceNode; gain: GainNode; speed: number } | null = null;
  const roll = (speed: number) => {
    if (!wheels) {
      if (speed === 0) return;
      const source = context.createBufferSource();
      const gain = gainAt(0, master);
      source.buffer = buffer(wheelSamples(rate, rand));
      source.loop = true;
      source.connect(gain);
      source.start();
      wheels = { source, gain, speed: 0 };
    }
    if (Math.abs(speed - wheels.speed) < 0.02 && speed !== 0) return;
    if (speed === 0 && wheels.speed === 0) return;
    wheels.speed = speed;
    wheels.gain.gain.setTargetAtTime(Math.min(1, speed / 1.4) * 0.22, context.currentTime, 0.08);
    wheels.source.playbackRate.setTargetAtTime(0.65 + 0.35 * Math.min(2, speed / 1.4), context.currentTime, 0.08);
  };

  let pianist: 'huu' | 'game' = 'game';
  let piece: { start: number; scheduled: number } | null = null;
  let played = false;
  const ramp = (param: AudioParam, from: number, to: number, seconds: number) => {
    const now = context.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(from, now);
    param.linearRampToValueAtTime(to, now + seconds);
  };
  const stopGamePiano = () => {
    if (!piece) return;
    piece = null;
    const now = context.currentTime;
    ramp(own.gain, own.gain.value, 0, 0.2);
    for (const voice of voices.filter((v) => !v.mine)) {
      // Notes that have not sounded yet are cancelled by stopping them before they start.
      voice.source.stop(now + 0.22);
      voices.splice(voices.indexOf(voice), 1);
    }
  };
  const gameTurn = (t: number) => {
    const now = context.currentTime;
    if (!piece) {
      piece = { start: now, scheduled: 0 };
      // The first time it comes in with the street; after Huu, at once but gently.
      const from = played ? 0 : Math.min(1, Math.max(0, t / FADE_IN));
      ramp(own.gain, from, 1, played ? 2 : Math.max(0.5, FADE_IN - t));
      played = true;
    }
    const at = now - piece.start;
    // After a hidden tab, what was missed is not played all at once.
    if (at - piece.scheduled > 1) piece.scheduled = at;
    const until = at + AHEAD;
    if (until <= piece.scheduled) return;
    for (const n of gamePiano(piece.scheduled, until)) {
      const when = Math.max(now, piece.start + n.at);
      release(play(n.note, n.strength, when, false), when + n.seconds);
    }
    piece.scheduled = until;
  };

  let stage: WalkStage = 'street';
  const enter = (next: WalkStage) => {
    if (next === stage) return;
    const was = stage;
    stage = next;
    if (next === 'light') ramp(master.gain, master.gain.value, 0, 2.6);
    else if (SILENT.has(next)) {
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setValueAtTime(0, context.currentTime);
      piece = null;
      for (const voice of [...voices]) drop(voice, context.currentTime);
    } else if (was === 'light' || SILENT.has(was)) ramp(master.gain, 0, 1, 0.3);
  };

  const once = (made: AudioBuffer, level: number) => {
    const source = context.createBufferSource();
    const gain = gainAt(level, master);
    source.buffer = made;
    source.connect(gain);
    source.onended = () => gain.disconnect();
    source.start();
  };

  let preparing: ReturnType<typeof setTimeout> | undefined;
  let gone = false;

  return {
    strike(note, strength, when) {
      if (gone || SILENT.has(stage)) return;
      const at = Math.max(when, context.currentTime);
      for (const voice of voices) {
        if (voice.mine && !voice.released && voice.note === note) release(voice, at);
      }
      if (strength > 0) play(note, strength, at, true);
    },
    update(state) {
      if (gone) return;
      enter(state.stage);
      if (SILENT.has(stage)) return;
      roll(Math.abs(state.speed));
      if (state.pianist !== pianist) {
        pianist = state.pianist;
        if (pianist === 'game') for (const voice of voices) if (voice.mine && !voice.released) release(voice, context.currentTime);
      }
      if (pianist === 'huu') stopGamePiano();
      else gameTurn(state.t);
    },
    buzz() {
      if (!gone) once(buffer(buzzSamples(rate)), 0.5);
    },
    door() {
      if (!gone) once(buffer(doorSamples(rate, rand)), 0.6);
    },
    setMuted(value) {
      muted.gain.value = value ? 0 : 1;
    },
    prepare() {
      if (gone || preparing !== undefined) return;
      // The game's own left hand goes below Huu's keys.
      let note = LOWEST - 3;
      const step = () => {
        if (gone) return;
        sample(note);
        note += 3;
        preparing = note <= sampleOf(89) ? setTimeout(step, 0) : undefined;
      };
      preparing = setTimeout(step, 0);
    },
    dispose() {
      if (gone) return;
      gone = true;
      clearTimeout(preparing);
      for (const voice of [...voices]) {
        voice.source.stop();
        voice.gain.disconnect();
      }
      voices.length = 0;
      wheels?.source.stop();
      wheels = null;
      samples.clear();
      muted.disconnect();
    },
  };
}
