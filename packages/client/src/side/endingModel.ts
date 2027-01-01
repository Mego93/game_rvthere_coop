import type { InputFields, CarriageFigure, CharacterId, FlightSideView, MetroSideView, MetroView, StreetSideView } from '@lodgy/shared';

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
  if (from.phase !== to.phase) return b;
  return { ...b, walk: { ...to, x: mix(from.x, to.x, t), speed: mix(from.speed, to.speed, t), phaseSeconds: mix(from.phaseSeconds, to.phaseSeconds, t) } };
}

export const myStop = (view: Pick<MetroView, 'phase' | 'current'>, me: CharacterId): boolean => view.phase === 'open' && view.current === me;

export const cutOff = (view: MetroView, me: CharacterId, told: boolean): boolean => told || (!view.aboard.includes(me) && view.current !== me);

export function carriageFigures(figures: CarriageFigure[], me: CharacterId, gone: boolean, last: CarriageFigure | null): CarriageFigure[] {
  if (!gone) return figures;
  const own = figures.find((f) => f.id === me) ?? last;
  return own ? [own] : [];
}

// The server merges the interact of an input it skips, not its use, so a tap must go as both.
export const pressedToGetOff = (fields: InputFields, button: boolean): InputFields => (button || fields.use ? { ...fields, use: true, interact: true } : fields);
