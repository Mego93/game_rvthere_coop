import { mulberry32 } from '../../ambient';
import { CHARACTER_IDS, CHARACTER_NAMES, isCharacterId, type CharacterId } from '../../characters';
import { deepFreeze } from '../../math';
import { MOMENTS_MAX, MOMENTS_MIN, MOMENTS_OF_A_KIND } from './constants';
import { WEEK_DAYS, type MomentKind, type PictureId, type WeekDay, type WeekMoment, type WeekPicture } from './types';

export interface MomentRow {
  day: WeekDay;
  // Least and most friends it names.
  friends: readonly [number, number];
  // Least and most of each number it needs.
  numbers: Readonly<Record<string, readonly [number, number]>>;
  weight: number;
  picture: PictureId;
  caption: (names: string, numbers: Record<string, number>, count: number) => string;
}

const ONE = [1, 1] as const;
const ANY = [1, 6] as const;
const DH = [1, 1_000_000] as const;
const TIMES = [1, 999] as const;
const SECONDS = 3600;
const MEDALS = ['Gold', 'Silver', 'Bronze'];
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

// In the order of the week: this order is also the order within a day.
export const MOMENT_KINDS: Readonly<Record<MomentKind, MomentRow>> = deepFreeze({
  golfBest: { day: 'sunday', friends: ONE, numbers: { points: [1, 100_000] }, weight: 6, picture: 'golf', caption: (who, n) => `${who} ruled PrimeGolf: ${plural(n.points!, 'point')}. Bow.` },
  coffeePaid: { day: 'sunday', friends: ONE, numbers: { dh: DH }, weight: 3, picture: 'coffee', caption: (who, n) => `${who} paid the coffee: ${n.dh} dh. A true hero.` },
  buggyMedal: { day: 'monday', friends: ANY, numbers: { medal: [1, 3], seconds: [1, SECONDS] }, weight: 7, picture: 'buggy', caption: (who, n) => `${MEDALS[n.medal! - 1]} for ${who}: ${plural(n.seconds!, 'second')} of buggy.` },
  outfits: { day: 'monday', friends: ANY, numbers: {}, weight: 5, picture: 'tailor', caption: (who) => `${who} dressed up. Marrakech may never recover.` },
  souvenirs: { day: 'monday', friends: ANY, numbers: { count: TIMES }, weight: 4, picture: 'souk', caption: (who, n, count) => `${who} got ${plural(n.count!, 'souvenir')}${count > 1 ? ' between them' : ''}. Poor suitcase.` },
  tipsPaid: { day: 'tuesday', friends: ONE, numbers: { dh: DH }, weight: 5, picture: 'dinner', caption: (who, n) => `${who} tipped ${n.dh} dh. Pure class, honestly.` },
  casinoWon: { day: 'tuesday', friends: ONE, numbers: { dh: DH }, weight: 7, picture: 'casino', caption: (who, n) => `${who} beat the casino: +${n.dh} dh. Do not ask how.` },
  casinoLost: { day: 'tuesday', friends: ONE, numbers: { dh: DH }, weight: 6, picture: 'casino', caption: (who, n) => `${who} gave the casino ${n.dh} dh. So generous.` },
  longestRun: { day: 'wednesday', friends: ONE, numbers: { moves: TIMES }, weight: 5, picture: 'massage', caption: (who, n) => `${who} aced the massage: ${plural(n.moves!, 'move')} in a row.` },
  yells: { day: 'wednesday', friends: ONE, numbers: { times: TIMES }, weight: 8, picture: 'yell', caption: (who, n) => `${who} yelled ${plural(n.times!, 'time')}. So relaxing.` },
  faints: { day: 'wednesday', friends: ONE, numbers: { times: TIMES }, weight: 9, picture: 'faint', caption: (who, n) => `${who} fainted ${plural(n.times!, 'time')}, with great elegance.` },
  carCost: { day: 'saturday', friends: ANY, numbers: { dh: [0, 1_000_000] }, weight: 6, picture: 'carReturn', caption: (who, n) => (n.dh === 0 ? `${who} gave back the car: not one dirham!` : `${who} gave back the car: ${n.dh} dh. Ouch.`) },
  video: { day: 'saturday', friends: ONE, numbers: { likes: [1, 10_000_000] }, weight: 7, picture: 'lounge', caption: (who, n) => `${who} on camera: ${plural(n.likes!, 'like')}. Call Hollywood.` },
  planeOnTime: { day: 'saturday', friends: ANY, numbers: { seconds: [0, SECONDS] }, weight: 8, picture: 'boarding', caption: (who, n) => `${who} made the plane with ${n.seconds === 0 ? 'not a second' : plural(n.seconds!, 'second')} to spare.` },
  planeLate: { day: 'saturday', friends: ANY, numbers: { seconds: [1, SECONDS] }, weight: 9, picture: 'boarding', caption: (who, n) => `${who} reached the plane ${plural(n.seconds!, 'second')} late. Heroes.` },
});

// The first ones open the look back, the sunset closes it.
export const GENERAL_PICTURES: readonly { picture: PictureId; caption: string }[] = deepFreeze([
  { picture: 'road', caption: 'The road. It was long, and it was ours.' },
  { picture: 'villa', caption: 'The villa. Home, for one week.' },
  { picture: 'medina', caption: 'The medina, where every street looks new.' },
  { picture: 'palms', caption: 'Palm trees. Very good at standing around.' },
  { picture: 'mountains', caption: 'The mountains, showing off in the distance.' },
  { picture: 'sunset', caption: 'A Marrakech sunset. What a week.' },
]);

const KINDS = Object.keys(MOMENT_KINDS) as MomentKind[];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function isMoment(value: unknown): value is WeekMoment {
  if (!isRecord(value) || typeof value.kind !== 'string' || !Object.hasOwn(MOMENT_KINDS, value.kind)) return false;
  const row = MOMENT_KINDS[value.kind as MomentKind];
  const { friends, numbers } = value;
  if (value.day !== row.day || !Array.isArray(friends) || !isRecord(numbers)) return false;
  if (friends.length < row.friends[0] || friends.length > row.friends[1] || !friends.every(isCharacterId) || new Set(friends).size !== friends.length) return false;
  return Object.entries(row.numbers).every(([key, [min, max]]) => {
    const n = numbers[key];
    return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
  });
}

// The moments worth showing, each once, as copies holding only what the kind needs.
export function validMoments(moments: readonly unknown[]): WeekMoment[] {
  const seen = new Map<string, WeekMoment>();
  for (const value of moments) {
    if (!isMoment(value)) continue;
    const numbers = Object.fromEntries(Object.keys(MOMENT_KINDS[value.kind].numbers).map((key) => [key, value.numbers[key]!]));
    const same = JSON.stringify([value.kind, [...value.friends].sort(), numbers]);
    if (!seen.has(same)) seen.set(same, { day: value.day, kind: value.kind, friends: [...value.friends], numbers });
  }
  return [...seen.values()];
}

function nameList(friends: readonly CharacterId[]): string {
  if (friends.length === CHARACTER_IDS.length) return 'Everyone';
  const names = friends.map((id) => CHARACTER_NAMES[id]);
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export const momentCaption = (m: WeekMoment): string => MOMENT_KINDS[m.kind].caption(nameList(m.friends), m.numbers, m.friends.length);

function pick(moments: WeekMoment[], seed: number, present: readonly CharacterId[]): Set<WeekMoment> {
  const rand = mulberry32(seed);
  const ties = new Map(moments.map((m) => [m, rand()]));
  const ranked = [...moments].sort((a, b) => MOMENT_KINDS[b.kind].weight - MOMENT_KINDS[a.kind].weight || ties.get(a)! - ties.get(b)!);
  const chosen = new Set<WeekMoment>();
  const take = (m: WeekMoment | undefined) => {
    if (m && chosen.size < MOMENTS_MAX) chosen.add(m);
  };
  for (const day of WEEK_DAYS) take(ranked.find((m) => m.day === day));
  for (const id of CHARACTER_IDS) {
    if (present.includes(id) && ![...chosen].some((m) => m.friends.includes(id))) take(ranked.find((m) => m.friends.includes(id)));
  }
  while (chosen.size < MOMENTS_MAX) {
    const left = ranked.filter((m) => !chosen.has(m));
    take(left.find((m) => [...chosen].filter((other) => other.kind === m.kind).length < MOMENTS_OF_A_KIND) ?? left[0]);
  }
  return chosen;
}

export function chooseMoments(moments: readonly unknown[], options: { seed: number; present: readonly CharacterId[] }): WeekPicture[] {
  const valid = validMoments(moments);
  const chosen = valid.length > MOMENTS_MAX ? pick(valid, options.seed, options.present) : new Set(valid);
  const shown: WeekPicture[] = valid
    .filter((m) => chosen.has(m))
    .sort((a, b) => WEEK_DAYS.indexOf(a.day) - WEEK_DAYS.indexOf(b.day) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind))
    .map((m, i) => ({ id: `${m.kind}-${i}`, picture: MOMENT_KINDS[m.kind].picture, day: m.day, friends: m.friends, caption: momentCaption(m), general: false }));
  const missing = MOMENTS_MIN - shown.length;
  if (missing <= 0) return shown;
  const friends = CHARACTER_IDS.filter((id) => options.present.includes(id));
  const general = (g: (typeof GENERAL_PICTURES)[number]): WeekPicture => ({ id: `general-${g.picture}`, picture: g.picture, day: null, friends: [...friends], caption: g.caption, general: true });
  return [...GENERAL_PICTURES.slice(0, missing - 1).map(general), ...shown, general(GENERAL_PICTURES[GENERAL_PICTURES.length - 1]!)];
}
