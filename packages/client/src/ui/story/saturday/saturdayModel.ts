import { CASE_LOAD_REACH, CASE_SPOTS, CASE_TAKE_REACH, CHARACTER_IDS, CHARACTER_NAMES, VEHICLES, add, rotate, vec3, type CharacterId, type Quat, type StoryStateMessage, type Vec3 } from '@lodgy/shared';
import { bearingTo } from '../../hud/compass';
import type { HudModel } from '../../hud/hudModel';

export interface SaturdayInput {
  me: CharacterId;
  present: readonly CharacterId[];
  onRoad: boolean;
  // Null in a seat or down.
  feet: Vec3 | null;
  car: { pos: Vec3; rot: Quat } | null;
}

export interface SaturdayModel {
  title: string;
  line: string;
  urgent: boolean;
  prompt: string | null;
  mark: { x: number; z: number } | null;
  // With a suitcase in the hands nothing else can be used.
  carrying: boolean;
}

// As the server has it.
const REACH_HEIGHT = 1.5;

export const carBack = (car: { pos: Vec3; rot: Quat }): Vec3 => add(car.pos, rotate(car.rot, vec3(0, 0, VEHICLES.lodgy!.halfExtents.z)));

const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const near = (feet: Vec3, at: Vec3, reach: number) => Math.abs(at.y - feet.y) <= REACH_HEIGHT && flat(at, feet) <= reach;

export function saturdayModel(state: StoryStateMessage, input: SaturdayInput): SaturdayModel | null {
  const view = state.saturday;
  if (!view) return null;
  const plain = (title: string, line: string, more: Partial<SaturdayModel> = {}): SaturdayModel => ({ title, line, urgent: false, prompt: null, mark: null, carrying: false, ...more });
  if (input.onRoad) return view.soon ? plain('Car returned', 'The inspection is coming soon') : plain('Return the rental car', 'Stop in the bay at the end of the road');
  const { me, present, feet, car } = input;
  const own = view.cases[me];
  const packed = present.filter((id) => view.cases[id] === 'car').length;
  const count = `${packed}/${present.length} packed`;
  const back = car ? carBack(car) : null;
  let prompt: string | null = null;
  let mark: SaturdayModel['mark'] = null;
  let line: string;
  if (own === 'bed') {
    const spot = CASE_SPOTS[me];
    mark = { x: spot.x, z: spot.z };
    line = `Your suitcase is at the foot of your bed · ${count}`;
    if (feet && near(feet, spot, CASE_TAKE_REACH)) prompt = 'F to take your suitcase';
  } else if (own === 'hand') {
    mark = back ? { x: back.x, z: back.z } : null;
    line = `Load it at the back of the car · ${count}`;
    if (feet && back && flat(feet, back) <= CASE_LOAD_REACH) prompt = 'F to load your suitcase';
  } else {
    const late = present.filter((id) => view.cases[id] !== 'car').map((id) => CHARACTER_NAMES[id]);
    line = late.length ? `Waiting for ${late.join(', ')} · ${count}` : 'All packed: use the gate to leave';
  }
  if (!prompt && feet && own !== 'hand') {
    const other = CHARACTER_IDS.find((id) => id !== me && view.cases[id] === 'bed' && near(feet, CASE_SPOTS[id], CASE_TAKE_REACH));
    if (other) prompt = `That is ${CHARACTER_NAMES[other]}’s suitcase`;
  }
  const carrying = own === 'hand';
  if (state.leavingIn !== undefined) return { title: `Leaving in ${state.leavingIn} s`, line: 'Use the gate again to stay', urgent: true, prompt, mark, carrying };
  return plain('Saturday: flight day', line, { prompt, mark, carrying });
}

// The compass and the radar lead to the suitcase, then to the car.
export function caseHud<T extends Pick<HudModel, 'goal' | 'mapEntities'>>(model: T, opts: { mark: { x: number; z: number } | null; from: Vec3 | null }): T {
  const { mark, from } = opts;
  if (!mark || !from) return model;
  const goal = { bearing: bearingTo(from, { x: mark.x, y: from.y, z: mark.z }), distance: flat(mark, from) };
  return { ...model, goal, mapEntities: [...model.mapEntities, { id: 'case', kind: 'restaurant' as const, x: mark.x, z: mark.z }] };
}
