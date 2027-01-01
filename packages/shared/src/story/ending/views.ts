import type { CharacterId } from '../../characters';
import type { FlightView, MetroView, WeekCard } from '../homeward/types';
import type { WalkView } from '../walkHomePiano/street';

// What of the week's ending goes over the network.

export interface FlightSideView {
  kind: 'flight';
  // Who has a seat.
  present: CharacterId[];
  flight: FlightView;
}

// A friend in the carriage, as the carriage scene takes him.
export interface CarriageFigure {
  id: CharacterId;
  x: number;
  yaw: number;
  moving: boolean;
}

export interface MetroSideView {
  kind: 'metro';
  metro: MetroView;
  // Those the viewer can still see.
  figures: CarriageFigure[];
  // The week's card of the friend whose colour is lit.
  card?: WeekCard;
}

export interface StreetSideView {
  kind: 'street';
  // The viewer's own, and nobody else's.
  walk: WalkView;
  // s without input, which a replay of his walk needs.
  idle: number;
  // The order of the pictures on his walls.
  seed: number;
}
