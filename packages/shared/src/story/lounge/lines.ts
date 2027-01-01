import type { LoungeVideoKind } from './videos';

export const LOUNGE_APP = 'Instaglam';
export const LOUNGE_CARD = 'Américain Excès';

export const LOUNGE_TITLES: Readonly<Record<LoungeVideoKind, string>> = Object.freeze({
  sartorial: 'Sartorial', buffet: 'The free buffet', card: 'Américain Excès', guide: 'Lounge secrets', review: 'One star out of five',
});

export const LOUNGE_POSE_NAMES: Readonly<Record<LoungeVideoKind, readonly [string, string, string]>> = Object.freeze({
  sartorial: ['The cuff', 'The lapel', 'The long look'],
  buffet: ['The bite', 'The plate', 'The wink'],
  card: ['The lift', 'The gleam', 'The nod'],
  guide: ['The point', 'The whisper', 'The thumb'],
  review: ['The sigh', 'The star', 'The shrug'],
});

const SUIT_CAPTIONS = ['A sleeve ends where respect begins.', 'One centimetre of cuff. Not two. Two is a cry for help.', 'The tailor cried. I let him.'] as const;

const CAPTIONS: Readonly<Record<LoungeVideoKind, readonly [string, string, string]>> = {
  sartorial: ['This is a T-shirt sleeve. Observe it anyway.', 'Sartorial is a state of mind. Mine was in the wash.', 'No suit. The suit was within.'],
  buffet: ['It is free, so it has no calories.', 'I will describe the taste.', 'It is gone. The taste was good.'],
  card: ['It is metal. Do not bend. I have tried.', 'Hold it with your knees, not your back.', 'It opens doors. This one was already open.'],
  guide: ['Nobody knows about this chair.', 'Water. But in a small bottle.', 'Follow for more chairs.'],
  review: ['The chair: cold. The tea: warm. Reversed, it would be a lounge.', 'The olives have stones. In them.', 'One star. For the door, on the way out.'],
};

export const loungeCaptions = (kind: LoungeVideoKind, suit: boolean): readonly string[] => (kind === 'sartorial' && suit ? SUIT_CAPTIONS : CAPTIONS[kind]);

export const LOUNGE_COMPLAINTS = Object.freeze([
  'The air conditioning has a personality. I do not like it.',
  'Who chose this carpet? I want a name.',
  'This tea is wet.',
  'Your video is too long and I am in it.',
]);

export const loungeComments = (score: number): readonly string[] =>
  score >= 85 ? ['I have watched this at work. I no longer have work.', 'crying in the buffet']
    : score >= 60 ? ['the green one should have his own channel', 'I bought the sleeve']
      : score >= 30 ? ['who is the green one', 'saved for the chair']
        : ['my cousin liked it by accident', 'is this an advert for the carpet'];

export const LOUNGE_CALL = 'Lodgy Air calls Luiz and his friends to the plane. Luiz, please stand up. Luiz.';
