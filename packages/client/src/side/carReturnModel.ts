import type { CarReturnSideView, CharacterId, InspectionEffect } from '@lodgy/shared';
import type { SoundName } from '../audio/soundMap';
import { WAITING } from '../render/carReturn/returnPeople';
import type { ReturnFigure } from '../render/carReturn/returnScene';
import { createSoundGate } from './soundGate';
import type { SideControls } from './sideStage';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const turned = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function blendReturn(a: CarReturnSideView, b: CarReturnSideView, t: number): CarReturnSideView {
  const [from, to] = [a.inspection.inspector, b.inspection.inspector];
  return {
    ...b,
    inspection: {
      ...b.inspection,
      t: mix(a.inspection.t, b.inspection.t, t),
      fade: mix(a.inspection.fade, b.inspection.fade, t),
      inspector: { ...to, x: mix(from.x, to.x, t), z: mix(from.z, to.z, t), yaw: from.yaw + turned(from.yaw, to.yaw) * t },
    },
  };
}

// The friends watch him, a little unevenly.
export function returnFigures(view: CarReturnSideView, clock: number): ReturnFigure[] {
  const him = view.inspection.inspector;
  return view.friends.map(({ id, place }) => {
    const [x, z] = WAITING[place % WAITING.length]!;
    return { id, x, z, yaw: Math.atan2(x - him.x, z - him.z) + Math.sin(clock * 0.4 + place * 2) * 0.12 };
  });
}

export const returnControls = (me: CharacterId): SideControls => ({ jump: false, crouch: false, use: null, moan: me === 'luiz' });

export function createReturnSounds(): (effects: readonly InspectionEffect[], now: number) => SoundName[] {
  const gate = createSoundGate();
  return (effects, now) =>
    gate(effects.flatMap((effect): SoundName[] => {
      if (effect.kind === 'tap') return ['impact'];
      if (effect.kind === 'sigh') return ['whoosh'];
      if (effect.kind === 'note') return ['click'];
      if (effect.kind === 'bill') return [effect.bill.total === 0 ? 'fanfare' : 'purchase'];
      return [];
    }), now);
}
