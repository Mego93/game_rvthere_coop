import { RUDE_REFUSAL_SECONDS, SELLER_RUDE_REACH, type OfferMessage } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { CHIP_ARM_SECONDS, createOfferBook, priceLines } from './offerBook';

const offer: OfferMessage = { type: 'offer', sellerId: 's3', itemId: 'rolax', name: 'Rolax Submariner-ish', kind: 'watches', price: 3000, rounds: 3 };
const near = () => 2;
const opened = () => {
  const book = createOfferBook();
  book.offer(offer);
  return book;
};

describe('the offer card', () => {
  test('opens on his price, with a counter below it', () => {
    expect(opened().card()).toMatchObject({ sellerId: 's3', price: 3000, rounds: 3, amount: 1800, note: '' });
  });

  test('the counter moves in fives between 5 and his price', () => {
    const book = opened();
    book.setAmount(1234);
    expect(book.card()!.amount).toBe(1235);
    book.step(100000);
    expect(book.card()!.amount).toBe(3000);
    book.step(-100000);
    expect(book.card()!.amount).toBe(5);
  });

  test('accept, counter and refuse say which seller', () => {
    expect(opened().accept()).toEqual({ type: 'haggle', sellerId: 's3', action: 'accept' });
    const book = opened();
    book.setAmount(1500);
    expect(book.counter()).toEqual({ type: 'haggle', sellerId: 's3', action: 'counter', amount: 1500 });
    expect(opened().refuse()).toEqual({ type: 'haggle', sellerId: 's3', action: 'refuse' });
  });

  test('with no card there is nothing to send', () => {
    const book = createOfferBook();
    expect([book.accept(), book.counter(), book.refuse(), book.refuseAgain(0, near)]).toEqual([null, null, null, null]);
  });

  test('his counter-offer stays on the card', () => {
    const book = opened();
    const told = book.result({ type: 'haggleResult', sellerId: 's3', outcome: 'counter', price: 2400, rounds: 2 }, 10);
    expect(book.card()).toMatchObject({ price: 2400, rounds: 2, amount: 1800 });
    expect(book.card()!.note).toContain('2400');
    expect(told).toEqual({ toast: null, sound: 'click' });
  });

  test('no cash keeps the card and says so', () => {
    const book = opened();
    book.result({ type: 'haggleResult', sellerId: 's3', outcome: 'noCash' }, 10);
    expect(book.card()!.note).toMatch(/not .*cash/i);
  });

  test('a sale closes the card and tells what was bought, fake and all', () => {
    const book = opened();
    const told = book.result({ type: 'haggleResult', sellerId: 's3', outcome: 'bought', price: 1700, itemId: 'rolax', fake: true, fakeText: 'The dial says "Rolax".' }, 10);
    expect(book.card()).toBeNull();
    expect(told.sound).toBe('purchase');
    expect(told.toast).toContain('1700');
    expect(told.toast).toContain('The dial says');
  });

  test.each(['insulted', 'left', 'rude'] as const)('%s closes the card with a line', (outcome) => {
    const book = opened();
    expect(book.result({ type: 'haggleResult', sellerId: 's3', outcome }, 10).toast).toBeTruthy();
    expect(book.card()).toBeNull();
  });

  test('after a refusal there are a few seconds to refuse him again, near him', () => {
    const book = opened();
    book.result({ type: 'haggleResult', sellerId: 's3', outcome: 'refused' }, 10);
    expect(book.card()).toBeNull();
    expect(book.chip(10 + RUDE_REFUSAL_SECONDS - 0.1, near)).toBe('s3');
    expect(book.chip(10 + 1, () => SELLER_RUDE_REACH + 1)).toBeNull();
    expect(book.refuseAgain(11, near)).toEqual({ type: 'haggle', sellerId: 's3', action: 'refuse' });
    expect(book.chip(11, near)).toBeNull();
  });

  test('the chance to refuse again passes', () => {
    const book = opened();
    book.result({ type: 'haggleResult', sellerId: 's3', outcome: 'refused' }, 10);
    expect(book.chip(10 + RUDE_REFUSAL_SECONDS + 0.1, near)).toBeNull();
    expect(book.refuseAgain(30, near)).toBeNull();
  });

  test('a seller who gives up or turns takes his card with him', () => {
    const book = opened();
    book.gone('s9');
    expect(book.card()).not.toBeNull();
    book.gone('s3');
    expect(book.card()).toBeNull();
  });

  test('a refused action keeps the card and says to step closer', () => {
    const book = opened();
    expect(book.error()).toBe(true);
    expect(book.card()!.note).toMatch(/closer/i);
    book.reset();
    expect(book.error()).toBe(false);
  });
});

describe('one answer at a time', () => {
  test('after a refusal the card sends nothing more', () => {
    const book = opened();
    expect(book.refuse()).not.toBeNull();
    expect([book.refuse(), book.accept(), book.counter(), book.refuseAgain(0, near)]).toEqual([null, null, null, null]);
    expect(book.card()!.waiting).toBe(true);
  });

  test.each(['accept', 'counter'] as const)('%s waits for his answer before anything else is sent', (action) => {
    const book = opened();
    expect(book[action]()).not.toBeNull();
    expect([book.accept(), book.counter(), book.refuse()]).toEqual([null, null, null]);
  });

  test('his counter-offer opens the card to the next answer', () => {
    const book = opened();
    book.counter();
    book.result({ type: 'haggleResult', sellerId: 's3', outcome: 'counter', price: 2400, rounds: 2 }, 10);
    expect(book.card()!.waiting).toBe(false);
    expect(book.counter()).not.toBeNull();
  });

  test('a refused purchase can be tried again, a refusal that failed just closes', () => {
    const buying = opened();
    buying.accept();
    buying.error();
    expect(buying.accept()).not.toBeNull();
    const leaving = opened();
    leaving.refuse();
    leaving.error();
    expect(leaving.card()).toBeNull();
  });

  test('the second tap of a quick double tap does not refuse him again', () => {
    const book = opened();
    book.refuse();
    book.result({ type: 'haggleResult', sellerId: 's3', outcome: 'refused' }, 10);
    expect(book.refuseAgain(10 + CHIP_ARM_SECONDS / 2, near)).toBeNull();
    expect(book.chip(10 + CHIP_ARM_SECONDS / 2, near)).toBe('s3');
    expect(book.refuseAgain(10 + CHIP_ARM_SECONDS, near)).not.toBeNull();
  });
});

describe('the price line', () => {
  test('the price, and the money in hand below it', () => {
    expect(priceLines(2390, 3000)).toEqual(['2,390 dh', 'you have 3,000 dh']);
  });
});
