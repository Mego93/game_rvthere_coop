import { CHARACTER_NAMES, LANES_VEHICLES, TIP_GESTURES, type CharacterId, type ClientMessage, type DemoView, type StoryStateMessage, type ThingKind, type TipGesture, type Vec3 } from '@lodgy/shared';
import { bearingTo } from '../../hud/compass';
import type { HudModel } from '../../hud/hudModel';

export interface FridayModel {
  part: 'dress' | 'search' | 'ride' | 'day' | 'demo';
  head: { title: string; line: string; urgent: boolean };
  note: string | null;
  // Something is in the hands, so the phone shows its large drop button.
  drop: boolean;
  excuses: { choice: TipGesture; text: string; lit: boolean }[] | null;
  noises: boolean;
  votes: { id: CharacterId; name: string; mine: boolean }[] | null;
  board: { winner: string; rows: { name: string; game: string; score: string; claps: string; boos: string; votes: string }[] } | null;
}

const EXCUSES: Readonly<Record<TipGesture, string>> = { menu: 'It’s a feature', phone: 'It’s the Wi-Fi', ceiling: 'It works on my machine' };
const DEMO_GAMES: Readonly<Record<CharacterId, string>> = { rafael: 'slop villa', sounile: 'villa zombie', nandan: 'b roll', alexander: 'nestore', luiz: 'nsfw x technoguy', huu: 'this game' };
const THING_NAMES: Readonly<Record<ThingKind, string>> = { top: 'top', trousers: 'trousers', jacket: 'jacket', shoeLeft: 'left shoe', shoeRight: 'right shoe', sock: 'sock', scarf: 'scarf', glove: 'glove', sock2: 'second sock' };
const DRESS_URGENT = 10;

const names = (ids: readonly CharacterId[]) => ids.map((id) => CHARACTER_NAMES[id]).join(' and ');
const plain = (part: FridayModel['part'], title: string, line: string, more: Partial<FridayModel> = {}): FridayModel =>
  ({ part, head: { title, line, urgent: false }, note: null, drop: false, excuses: null, noises: false, votes: null, board: null, ...more });

function dressingModel(view: NonNullable<StoryStateMessage['dressing']>, me: CharacterId, touch: boolean): FridayModel {
  const missing = view.things
    .filter((thing) => thing.owner === me && !('worn' in thing.at && thing.at.worn === me))
    .map((thing) => THING_NAMES[thing.kind] + ('held' in thing.at && thing.at.held !== me ? ` (${CHARACTER_NAMES[thing.at.held]} has it)` : ''));
  const held = view.things.find((thing) => 'held' in thing.at && thing.at.held === me);
  const line = missing.length > 0 ? `Missing: ${missing.join(', ')}` : 'You have all your clothes';
  return {
    ...plain('dress', '', line),
    head: { title: `5:00 · ${view.waiting ? 'Waiting for the others' : `${view.left} s`}`, line, urgent: !view.waiting && view.left <= DRESS_URGENT },
    note: held ? `Holding ${CHARACTER_NAMES[held.owner]}’s ${THING_NAMES[held.kind]} — ${touch ? 'Drop throws it, Use puts it on' : 'G throws it, F puts it on'}` : null,
    drop: held !== undefined,
  };
}

function searchModel(view: NonNullable<StoryStateMessage['search']>): FridayModel {
  const line = view.late ? 'The driver gives up waiting and comes for you' : view.called ? 'Shuttle found — everyone to the gold mark' : 'Find your shuttle';
  const counting = view.left !== undefined && !view.late;
  return { ...plain('search', '', line), head: { title: counting ? `5:20 · Sunrise in ${view.left} s` : '5:20', line, urgent: counting } };
}

function demoModel(view: DemoView, me: CharacterId, present: readonly CharacterId[]): FridayModel {
  if (view.phase === 'notice') return plain('demo', 'Demo night', `Starts in ${view.t} s — use the board again to cancel`);
  if (view.phase === 'show' && view.presenter) {
    const id = view.presenter;
    const mine = id === me;
    return plain('demo', `${CHARACTER_NAMES[id]}: ${DEMO_GAMES[id]}`, `${view.t} / 20 s · 👏 ${view.claps[id] ?? 0} · 👎 ${view.boos[id] ?? 0}`, {
      note: view.frozen ? 'ERROR — the demo has crashed' : mine && view.bug ? 'A bug! Pick the excuse' : null,
      excuses: mine ? TIP_GESTURES.map((choice) => ({ choice, text: EXCUSES[choice], lit: view.bug?.excuse === choice })) : null,
      noises: !mine,
    });
  }
  if (view.phase === 'vote') {
    const candidates = view.order.filter((id) => id !== me && present.includes(id));
    return plain('demo', 'Demo night', `Vote for the game of the week · ${view.t} s`, {
      votes: candidates.map((id) => ({ id, name: `${CHARACTER_NAMES[id]}: ${DEMO_GAMES[id]}`, mine: view.votes[me] === id })),
    });
  }
  const count = (id: CharacterId) => Object.values(view.votes).filter((vote) => vote === id).length;
  const winner = view.winners.length === 0 ? 'Demo night is over' : view.winners.length > 1 ? `${names(view.winners)} share the cup` : `${names(view.winners)} wins the cup${present.length === 1 ? ', unanimously' : ''}`;
  return plain('demo', 'Demo night', winner, {
    board: {
      winner,
      rows: view.order.map((id) => ({ name: CHARACTER_NAMES[id], game: DEMO_GAMES[id], score: String(view.scores[id] ?? 0), claps: String(view.claps[id] ?? 0), boos: String(view.boos[id] ?? 0), votes: String(count(id)) })),
    },
  });
}

function dayModel(state: StoryStateMessage, me: CharacterId, present: readonly CharacterId[]): FridayModel | null {
  const games = state.ownGames;
  if (!games || state.night) return null;
  const nap = state.napped?.includes(me) ? 'Nap ✓' : state.lying?.includes(me) ? 'Resting…' : 'Take a nap';
  const others = present.filter((id) => id !== me).map((id) => `${CHARACTER_NAMES[id]} ${games.progress[id] ?? 0}%`);
  const owner = games.helping[me];
  const helper = present.find((id) => games.helping[id] === me);
  const demoDue = state.sunset && state.goals.some((goal) => goal.id === 'demo' && goal.status === 'pending');
  return plain('day', `Your game ${games.progress[me] ?? 0}% · ${nap}`, others.join(' · '), {
    note: demoDue ? 'Demo night: use the board by the sofa' : owner ? `You help ${CHARACTER_NAMES[owner]}` : helper ? `${CHARACTER_NAMES[helper]} helps you` : null,
  });
}

// What Friday adds to the screen; null on any other day.
export function fridayModel(state: StoryStateMessage, me: CharacterId, present: readonly CharacterId[], touch: boolean): FridayModel | null {
  if (state.dressing) return dressingModel(state.dressing, me, touch);
  if (state.search) return searchModel(state.search);
  if (state.ride) return plain('ride', '6:30', state.ride.ending ? 'The flight is coming soon' : 'On the way to the balloons');
  if (state.demo) return demoModel(state.demo, me, present);
  return dayModel(state, me, present);
}

export type FridayAction = Extract<ClientMessage, { type: 'clap' | 'boo' | 'demoVote' }> | { type: 'excuse'; choice: TipGesture };

export function fridayKey(code: string, model: FridayModel | null): FridayAction | null {
  if (!model) return null;
  const digit = code.startsWith('Digit') ? Number(code.slice(5)) - 1 : -1;
  const excuse = model.excuses?.[digit];
  if (excuse) return { type: 'excuse', choice: excuse.choice };
  const vote = model.votes?.[digit];
  if (vote) return { type: 'demoVote', for: vote.id };
  if (model.noises && code === 'KeyJ') return { type: 'clap' };
  if (model.noises && code === 'KeyK') return { type: 'boo' };
  return null;
}

// s since the bug on screen was first shown here, which the server judges.
export function bugClock() {
  let id: number | null = null;
  let since = 0;
  let last = 0;
  let paused = false;
  return {
    see(next: number | null, now: number, halted = false): void {
      // A pause is not time spent answering.
      if (paused) since += now - last;
      if (next !== null && next !== id) since = now;
      id = next;
      last = now;
      paused = halted;
    },
    took: (now: number): number => Math.max(0, now - since),
  };
}

export function shuttleMark(state: StoryStateMessage | null): { x: number; z: number } | null {
  const search = state?.search;
  const place = search?.called ? LANES_VEHICLES[search.vehicles.indexOf('shuttle')] : undefined;
  return place ? { x: place.x, z: place.z } : null;
}

export const nearestVehicle = (at: Vec3): Vec3 => {
  const distance = (place: { x: number; z: number }) => Math.hypot(place.x - at.x, place.z - at.z);
  const place = LANES_VEHICLES.reduce((best, next) => (distance(next) < distance(best) ? next : best));
  return { x: place.x, y: at.y, z: place.z };
};

// In the lanes the radar leads nowhere until the shuttle is called.
export function fridayHud<T extends Pick<HudModel, 'goal' | 'mapEntities'>>(model: T, opts: { mark: { x: number; z: number } | null; from: Vec3 | null }): T {
  const { mark, from } = opts;
  const mapEntities: HudModel['mapEntities'] = model.mapEntities.filter((entity) => entity.kind !== 'checkpoint' && entity.kind !== 'vehicle');
  if (mark) mapEntities.push({ id: 'shuttle', kind: 'restaurant', x: mark.x, z: mark.z });
  const goal = mark && from ? { bearing: bearingTo(from, { x: mark.x, y: from.y, z: mark.z }), distance: Math.hypot(mark.x - from.x, mark.z - from.z) } : null;
  return { ...model, goal, mapEntities };
}

export type FridayCue = 'alarm' | 'crack' | 'chime';

// Sounds that come from a change of state, with no event of their own.
export function fridayCues(before: StoryStateMessage | null, next: StoryStateMessage): FridayCue[] {
  const cues: FridayCue[] = [];
  if (next.dressing && !before?.dressing) cues.push('alarm');
  if (next.demo?.frozen && !before?.demo?.frozen) cues.push('crack');
  if (next.demo?.phase === 'notice' && before?.demo?.phase !== 'notice') cues.push('chime');
  return cues;
}

// Everything heard is also shown.
export function heardLine(kind: string, name: string | undefined, state: StoryStateMessage): string | null {
  const who = name ?? 'Somebody';
  if (kind === 'honk') {
    if (name) return `${name} sounds the horn — follow the mark`;
    if (state.dressing) return 'The shuttle sounds its horn: hurry!';
    return state.search?.late ? 'The driver is coming, horn on' : null;
  }
  if (kind === 'chickens') return 'Cluck! The chickens burst out';
  if (kind === 'tourists') return 'Sleepy tourists shout';
  if (kind === 'taxi') return 'The taxi driver wakes: “Airport?”';
  if (kind === 'bread') return `The baker gives ${who} warm bread`;
  if (kind === 'clap') return `👏 ${who} claps`;
  if (kind === 'boo') return `👎 ${who} boos`;
  return null;
}

// The morning and the show take no spot; during the notice the board still calls it off.
export const spotsShut = (state: StoryStateMessage | null | undefined): boolean =>
  !!(state?.dressing || state?.search || state?.ride || (state?.demo && state.demo.phase !== 'notice'));

// Whether Friday has its own use for this spot, so that the usual menu stays shut.
export const takesSpot = (kind: string, state: StoryStateMessage | null | undefined): boolean =>
  spotsShut(state) || (kind === 'board' && state?.sunset === true && state.goals.some((goal) => goal.id === 'demo' && goal.status === 'pending'));

export const boardPrompt = (state: StoryStateMessage | null | undefined): string => (state?.demo ? 'F to call off demo night' : 'F to start demo night');
