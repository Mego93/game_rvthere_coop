import { expect, test } from 'vitest';
import { CHAT_GAP, chatBottom } from './chatPlace';

const column = { left: 16, right: 416 };
const box = (left: number, right: number, top: number, bottom: number) => ({ left, right, top, bottom });

test('the chat sits a gap above the highest block under its column', () => {
  const cash = box(16, 90, 680, 704);
  const health = box(300, 380, 660, 704);
  expect(chatBottom([cash, health], column, 720, 0, 0)).toBe(720 - 660 + CHAT_GAP);
  expect(chatBottom([cash], column, 720, 0, 0)).toBe(720 - 680 + CHAT_GAP);
});

test('a block beside the column, in the upper half or not shown does not lift it', () => {
  expect(chatBottom([box(500, 600, 600, 700), box(16, 200, 100, 140), box(0, 0, 0, 0)], column, 720, 8, 0)).toBe(8);
});

test('a block as tall as the screen below its middle lifts the chat over it', () => {
  expect(chatBottom([box(60, 780, 56, 320)], { left: 8, right: 230 }, 340, 0, 0)).toBe(340 - 56 + CHAT_GAP);
});

test('the keyboard lifts the chat above itself when it reaches higher than the blocks', () => {
  expect(chatBottom([box(8, 60, 300, 330)], column, 340, 0, 180)).toBe(180 + CHAT_GAP);
  expect(chatBottom([box(8, 60, 100, 330)], column, 340, 0, 180)).toBe(240 + CHAT_GAP);
});
