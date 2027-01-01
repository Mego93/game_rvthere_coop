import type * as THREE from 'three';
import type { BuiltCourse, CharacterId, PlayerSnapshot, Quat, StoryStateMessage, Vec3 } from '@lodgy/shared';
import { createSaturdayLook } from '../../../render/saturdayLook';
import { saturdayModel, type SaturdayModel } from './saturdayModel';
import { createSaturdayUi } from './saturdayUi';

export interface SaturdayScreen {
  // The local player first of all, at his predicted place.
  friends: readonly { id: CharacterId; player: PlayerSnapshot }[];
  me: CharacterId | null;
  present: readonly CharacterId[];
  car: { pos: Vec3; rot: Quat } | null;
  playing: boolean;
}

export function createSaturday(doc: Document, course: BuiltCourse, opts: { lite: boolean; touch: boolean; vehicle: THREE.Object3D }) {
  const look = createSaturdayLook(course, opts);
  const onRoad = course.id === 'airport-road';
  const ui = createSaturdayUi(doc, { touch: opts.touch, road: onRoad });

  return {
    group: look.group,
    frame(state: StoryStateMessage | null, screen: SaturdayScreen): SaturdayModel | null {
      const mine = screen.friends.find((friend) => friend.id === screen.me)?.player;
      const feet = mine && mine.seat === null && mine.downed === null ? mine.pos : null;
      look.frame({ cases: state?.saturday?.cases ?? null, friends: screen.friends.map(({ id, player }) => ({ id, pos: player.pos, yaw: player.yaw })), self: screen.me, car: screen.car, vehicle: opts.vehicle });
      const model = state && screen.me ? saturdayModel(state, { me: screen.me, present: screen.present, onRoad, feet, car: screen.car }) : null;
      ui.update(model);
      ui.setVisible(screen.playing);
      return model;
    },
    dispose() {
      look.dispose();
      ui.dispose();
    },
  };
}
