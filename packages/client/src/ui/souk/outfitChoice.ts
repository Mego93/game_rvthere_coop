import { OUTFIT_COLOURS, OUTFIT_JACKETS, OUTFIT_SHIRTS, OUTFIT_TROUSERS, isOutfitPick, outfitPrice, type OutfitChoice, type OutfitPick } from '@lodgy/shared';

export const OUTFIT_ROWS: readonly { key: keyof OutfitPick; label: string; choices: readonly OutfitChoice[] }[] = [
  { key: 'jacket', label: 'Jacket', choices: OUTFIT_JACKETS },
  { key: 'shirt', label: 'Shirt', choices: OUTFIT_SHIRTS },
  { key: 'trousers', label: 'Trousers', choices: OUTFIT_TROUSERS },
  { key: 'colour', label: 'Colour', choices: OUTFIT_COLOURS },
];

export function createOutfitChoice() {
  let outfit: OutfitPick = { jacket: OUTFIT_JACKETS[0]!.id, shirt: OUTFIT_SHIRTS[0]!.id, trousers: OUTFIT_TROUSERS[0]!.id, colour: OUTFIT_COLOURS[0]!.id };
  return {
    pick(key: keyof OutfitPick, id: string) {
      const next = { ...outfit, [key]: id };
      if (isOutfitPick(next)) outfit = next;
    },
    outfit: () => outfit,
    view(bank: number) {
      const price = outfitPrice(outfit);
      return { outfit, price, left: bank - price, affordable: bank >= price };
    },
  };
}
