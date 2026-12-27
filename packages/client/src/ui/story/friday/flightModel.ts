import {
  BAG_SIZE, BASKET, BURNER_RANGE, CHARACTER_NAMES, FLIGHT_STOPS, GRAB_RANGE, HELP_RANGE, HORN_AT, PHOTO_AT, PHOTO_SECONDS, placeOf, placePos,
  type CharacterId, type FlightBoard, type FlightView, type Garment, type MissingThing, type Vec3,
} from '@lodgy/shared';

// What the flight puts on the screen, worked out from the state alone.

export type FlightState = FlightView & { board?: FlightBoard };

export interface FlightContext {
  me: CharacterId;
  // Own feet, in the frame where the basket's floor is at the view's basketY.
  pos: Vec3 | null;
  others: Partial<Record<CharacterId, Vec3>>;
}

export type FlightAct =
  | { kind: 'burner' | 'leave'; label: string }
  | { kind: 'grab'; what: string; label: string }
  | { kind: 'help'; who: CharacterId; label: string };

export interface FlightModel {
  head: { title: string; line: string; urgent: boolean };
  note: string | null;
  bag: string | null;
  // Up and down, for who holds the burner.
  burner: { up: boolean; down: boolean } | null;
  act: FlightAct | null;
  board: { rows: { name: string; fetched: string; falls: string; missing: string }[]; titles: string[] } | null;
  photo: boolean;
}

export const GARMENT_NAMES: Record<Garment, string> = { top: 'top', trousers: 'trousers', jacket: 'jacket', leftShoe: 'left shoe', rightShoe: 'right shoe', sock: 'sock', secondSock: 'other sock', scarf: 'scarf', glove: 'glove' };

const carried = (item: MissingThing | 'gas', me: CharacterId): string =>
  item === 'gas' ? 'spare gas' : `${item.owner === me ? 'your' : `${CHARACTER_NAMES[item.owner]}’s`} ${GARMENT_NAMES[item.garment]}`;

const aboard = (pos: Vec3, floor: number): boolean => Math.abs(pos.x) <= BASKET.halfX && Math.abs(pos.z) <= BASKET.halfZ && pos.y - floor > -0.3 && pos.y - floor < 1.5;
const away = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function head(view: FlightState, me: CharacterId): FlightModel['head'] {
  const missing = view.friends[me]?.missing ?? [];
  const line = missing.length > 0 ? `Still missing: ${missing.map((g) => GARMENT_NAMES[g]).join(', ')}` : 'Nothing of yours is missing';
  if (view.part.startsWith('stop')) {
    const s = Math.ceil(view.left);
    return { title: `Stop ${view.stop} of ${FLIGHT_STOPS.length} · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, line, urgent: view.left <= HORN_AT };
  }
  const title = view.part === 'takeoff' ? 'Hot tea, and up we go' : view.part === 'sunrise' ? 'Sunrise over the Atlas' : view.part === 'board' ? 'Down on the sand' : 'The wind carries you on';
  return { title, line, urgent: false };
}

function note(view: FlightState, me: CharacterId): string | null {
  const own = view.friends[me];
  if (own?.state === 'down') return own.left > 0 ? `You are down — up again in ${Math.ceil(own.left)} s` : 'You are down — a friend can help you up';
  if (own?.state === 'chute') return 'Parachute — back to the basket';
  if (own?.state === 'lift') return `Left behind — the strangers bring you in ${Math.ceil(own.left)} s`;
  if (view.burn) return `${view.burn.by === 'pilot' ? 'The pilot' : CHARACTER_NAMES[view.burn.by]} fires the burner: going ${view.burn.way > 0 ? 'up' : 'down'}`;
  return view.part.startsWith('stop') && view.left <= HORN_AT ? 'The wind is coming back!' : null;
}

function act(view: FlightState, { me, pos, others }: FlightContext): FlightAct | null {
  const own = view.friends[me];
  if (!own || !pos || own.state !== 'up') return null;
  const inBasket = aboard(pos, view.basketY);
  if (inBasket)
    for (const [id, friend] of Object.entries(view.friends) as [CharacterId, NonNullable<FlightState['friends'][CharacterId]>][]) {
      const there = others[id];
      if (id === me || friend.state !== 'down' || !there || away(pos, there) > HELP_RANGE) continue;
      return { kind: 'help', who: id, label: `Hold to help ${CHARACTER_NAMES[id]} up${friend.help > 0 ? ` · ${Math.round(friend.help * 100)}%` : ''}` };
    }
  if (!view.part.startsWith('stop')) return null;
  const stop = FLIGHT_STOPS[view.stop - 1]!;
  if (own.bag.length < BAG_SIZE) {
    const near = [
      ...view.things.map((t) => ({ what: t.id, place: t.place, name: `${t.owner === me ? 'your' : `${CHARACTER_NAMES[t.owner]}’s`} ${GARMENT_NAMES[t.garment]}` })),
      ...view.gas.map((g) => ({ what: 'gas', place: g.place, name: 'the spare gas' })),
    ]
      .map((t) => ({ ...t, far: away(pos, placePos(placeOf(stop, t.place))) }))
      .filter((t) => t.far <= GRAB_RANGE)
      .sort((a, b) => a.far - b.far)[0];
    if (near) return { kind: 'grab', what: near.what, label: `Take ${near.name}` };
  }
  if (view.burner === me) return { kind: 'leave', label: 'Let go of the burner' };
  if (view.burner === null && stop.levels > 1 && inBasket && Math.hypot(pos.x, pos.z) <= BURNER_RANGE) return { kind: 'burner', label: 'Take the burner' };
  return null;
}

export function flightModel(view: FlightState, context: FlightContext): FlightModel {
  const { me } = context;
  const bag = view.friends[me]?.bag ?? [];
  const names = (ids: CharacterId[]) => ids.map((id) => CHARACTER_NAMES[id]).join(', ');
  const board = view.board;
  return {
    head: head(view, me),
    note: note(view, me),
    bag: bag.length === 0 ? null : `${bag.length >= BAG_SIZE ? 'Bag full' : 'In your bag'}: ${bag.map((item) => carried(item, me)).join(', ')}`,
    burner:
      view.burner === me && view.part.startsWith('stop')
        ? { up: !view.burn && view.level < FLIGHT_STOPS[view.stop - 1]!.levels - 1, down: !view.burn && view.level > 0 }
        : null,
    act: act(view, context),
    board: board
      ? {
          rows: (Object.entries(board.friends) as [CharacterId, NonNullable<FlightBoard['friends'][CharacterId]>][]).map(([id, f]) => ({
            name: CHARACTER_NAMES[id], fetched: String(f.fetched), falls: String(f.falls), missing: f.missing.map((g) => GARMENT_NAMES[g]).join(', ') || '—',
          })),
          titles: [`Best dressed: ${names(board.bestDressed)}`, ...(board.mostAir.length > 0 ? [`Most time in the air: ${names(board.mostAir)}`] : [])],
        }
      : null,
    photo: view.part === 'sunrise' && view.drift.t >= PHOTO_AT && view.drift.t < PHOTO_AT + PHOTO_SECONDS,
  };
}
