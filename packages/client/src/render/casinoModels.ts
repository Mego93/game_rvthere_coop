import { PALAIS_MODELS, loadRoomModels, roomEntry, type RoomModelEntry } from './palaisModels';

// The casino's own models, and those it shares with the restaurant.
export const CASINO_OWN = {
  'slot-red': roomEntry('casino', 'slot-red', 1.62, Math.PI, 0.6, 0, 0xe0a8a8),
  'slot-old': roomEntry('casino', 'slot-old', 1.1, Math.PI, 0.7, 0.2, 0xe8c88e),
  rope: roomEntry('casino', 'rope', 1.6, Math.PI / 2, 0.8, 0.2, 0xffd08a),
  'bar-stool': roomEntry('casino', 'bar-stool', 0.62, 0, 0.8, 0.2),
} satisfies Record<string, RoomModelEntry>;

const { chandelier, monstera, strelitzia, areca, fanous, 'star-lamp': starLamp, 'wall-lamp': wallLamp, frame, bottles, roses, 'ice-bucket': iceBucket } = PALAIS_MODELS;
export const CASINO_MODELS = { ...CASINO_OWN, chandelier, monstera, strelitzia, areca, fanous, 'star-lamp': starLamp, 'wall-lamp': wallLamp, frame, bottles, roses, 'ice-bucket': iceBucket } satisfies Record<string, RoomModelEntry>;

export const loadCasinoModels = (lite: boolean): Promise<void> => loadRoomModels(CASINO_MODELS, lite);
