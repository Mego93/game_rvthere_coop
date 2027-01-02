import { CHARACTER_IDS, type CarriageFigure, type CharacterId, type FlightSideView, type MetroSideView, type MetroView, type StreetSideView, type WalkStage } from '@lodgy/shared';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function blendFlight(a: FlightSideView, b: FlightSideView, t: number): FlightSideView {
  const [from, to] = [a.flight, b.flight];
  if (from.part !== to.part) return b;
  const beat = to.beat && from.beat?.index === to.beat.index ? { ...to.beat, in: mix(from.beat.in, to.beat.in, t) } : to.beat;
  const through = from.picture === to.picture ? mix(from.through, to.through, t) : to.through;
  return { ...b, flight: { ...to, t: mix(from.t, to.t, t), left: mix(from.left, to.left, t), through, beat } };
}

export function blendMetro(a: MetroSideView, b: MetroSideView, t: number): MetroSideView {
  const [from, to] = [a.metro, b.metro];
  const figures = b.figures.map((figure) => {
    const old = a.figures.find((f) => f.id === figure.id);
    return old ? { ...figure, x: mix(old.x, figure.x, t) } : figure;
  });
  if (from.phase !== to.phase) return { ...b, figures };
  return { ...b, figures, metro: { ...to, t: mix(from.t, to.t, t), left: mix(from.left, to.left, t), doors: mix(from.doors, to.doors, t), speed: mix(from.speed, to.speed, t) } };
}

export function blendStreet(a: StreetSideView, b: StreetSideView, t: number): StreetSideView {
  const [from, to] = [a.walk, b.walk];
  if (from.stage !== to.stage || from.seated !== to.seated) return b;
  return { ...b, walk: { ...to, x: mix(from.x, to.x, t), speed: mix(from.speed, to.speed, t), into: mix(from.into, to.into, t) } };
}

export const myStop = (view: Pick<MetroView, 'phase' | 'current'>, me: CharacterId): boolean => view.phase === 'open' && view.current === me;

export const cutOff = (view: MetroView, me: CharacterId, told: boolean): boolean => told || (!view.aboard.includes(me) && view.current !== me);

export function carriageFigures(figures: CarriageFigure[], me: CharacterId, gone: boolean, last: CarriageFigure | null): CarriageFigure[] {
  if (!gone) return figures;
  const own = figures.find((f) => f.id === me) ?? last;
  return own ? [own] : [];
}


export const offTrain = (view: Pick<MetroView, 'aboard' | 'current'>, cut: ReadonlySet<CharacterId>): CharacterId[] =>
  CHARACTER_IDS.filter((id) => cut.has(id) || (!view.aboard.includes(id) && view.current !== id));

const MENU_SECONDS = 3;

// The menu button stands over the group photo and the last words for a moment after a touch or a key, so that nobody is locked in.
export function createQuietMenu(): { touch(): void; hidden(stage: WalkStage, now: number): boolean } {
  let touched = false;
  let until = 0;
  return {
    touch: () => (touched = true),
    hidden(stage, now) {
      if (touched) until = now + MENU_SECONDS;
      touched = false;
      return (stage === 'photo' || stage === 'dark' || stage === 'words' || stage === 'done') && now >= until;
    },
  };
}
