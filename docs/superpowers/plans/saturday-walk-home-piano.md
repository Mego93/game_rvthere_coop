# Saturday, part 2: the walk home (a piece that stands alone)

Spec: `docs/superpowers/specs/2026-12-24-saturday-design.md`, "The walk home", "Huu's piano", "Afterwards" and "The private album". The numbers not repeated here are the spec's. The owner asked for a short plan and no wait for a go-ahead.

**In:** the rules of the street and of the piano, the drawing, the sound, a development page.
**Out:** the metro, the flight, the lobby afterwards, messages, saving, and every connection to the game. Only new files, except both `CREDITS.md` for the one new model. What must be connected is listed in the pull request.

## Files

`packages/shared/src/story/walkHomePiano/` (rules, no DOM, no clock of their own):

| File | Exports |
|---|---|
| `constants.ts` | every number below |
| `street.ts` | `newWalkHome()`, `enterStreet(w, id)`, `leaveStreet(w, id)`, `closeMetro(w)`, `stepWalkHome(w, dt, inputs): WalkEffect[]`, `walkView(w, id): WalkView \| null`, `pianist(w)`, `hearsHuu(w, id)` |
| `ending.ts` | `endingAt(seconds): { stage, into, length }` |
| `keys.ts` | `WHITE_CODES`, `BLACK_CODES`, `OCTAVE_BASES`, `createHands()` |
| `notes.ts` | `PianoNote`, `isPianoNote`, `createNoteGate()`, `createPlayback(delay?)` |
| `melody.ts` | `MELODY`, `createGuide()`, `gamePiano(from, to)` |
| `pictures.ts` | `pictureAt(slot, count, seed)` |
| `index.ts` | all of it |

`packages/client/src/render/walkHomePiano/`: `shared.ts` (the way to the rules until `@lodgy/shared` exports them), `walkSound.ts` + `walkSamples.ts`, `walkPianoPanel.ts`, `walkMade.ts` (pictures made by the game), `walkPhotos.ts` (album, trip or made), `walkCredits.ts` + `creditMakers.ts`, `walkOverlay.ts`, `walkBatch.ts`, `walkFacade.ts`, `walkFurniture.ts`, `walkSet.ts`, `walkAssets.ts`, `walkScene.ts`, `walkDemo.ts`, and the page `packages/client/walk-home-piano.html` (development only, not in the build).

## Shared types

```ts
type WalkInput = { move: number; use: boolean; played: boolean }; // use is held, the rules find the press; played: a note since the last step
type WalkEffect = { kind: 'sit' | 'rise'; id: CharacterId } | { kind: 'lamp' | 'door' | 'done' };
type WalkStage = 'street' | 'buzz' | 'photo' | 'inside' | 'light' | 'dark' | 'words' | 'done';
interface WalkView { x: number; facing: 1 | -1; speed: number; auto: boolean; seated: boolean; canSit: boolean; canPlay: boolean;
  left: number | null; doorX: number | null; stage: WalkStage; into: number; length: number; pianist: 'huu' | 'game' }
type PianoNote = { note: number; strength: number; at: number }; // MIDI number; 1 to 127, 0 is the release; seconds on the sender's clock
```

## Rules

**The street**
1. x is metres from the metro's exit (0), growing toward home. Pace 1.4 m/s times `move` (clamped to −1..1, NaN is 0). x never goes below 0. `facing` keeps the last direction.
2. 20 s without input (|move| > 0.05, a press of use, or a note): the figure walks on by itself at 1.4 m/s, up at once if seated, until there is input again.
3. `left` is null until `closeMetro`; then 45 s, or 90 s when Huu is the only one in the street. A second call does nothing.
4. At 12 s left the lamp lights (`lamp`): each friend's `doorX` is set to his x + 16.5 m, out of the widest picture, and from then on he is walked there at the pace that arrives on time (distance ÷ time left, 1.4 m/s at first), whatever he presses. At 0 everybody present is exactly at his door (`door`, once). A step across several of these moments gives the same result as small steps.
5. A friend who comes in later than 12 s before the end gets a door at x + 1.375 m/s × the time left. After the door he is at it.
6. Leaving keeps a friend's place; coming back restores it, seated never. Someone who is away is not in the way of anything.
7. After the door, in seconds: buzz 2, photo 8, inside 3, light 3, dark 2, words 5, then `done` (once).

**The piano in the street**
8. Only Huu has it, at x = 14, reach 1.5 m, and only before the lamp. Use sits him down (x becomes 14, facing 1); moving gets him up. The press that sat him down never gets him up.
9. At the lamp he cannot play any more; he rises 3 s later (`rise`), then rule 4.
10. `pianist` is `huu` while Huu is present and seated and it is less than 10 s since he sat or last played; else `game`. The spec's last notes: Huu stays `pianist` until he rises.
11. `hearsHuu`: every friend in the street but Huu himself.

**The hands** (`createHands()` → `press(code, at, strength?)`, `release(code, at)`, `pedal(down, at)`, `octave(step, at)`, `touch(note, down, id, at, strength?)`, `all(at)`, `base`, `held()`; each returns `PianoNote[]`)
12. White, by `event.code`: KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote = 0 2 4 5 7 9 11 12 14 16 17 semitones. Black: KeyW KeyE KeyT KeyY KeyU KeyO KeyP = 1 3 6 8 10 13 15. KeyZ and KeyX: an octave down, up. Space: the pedal. Bases 48, 60, 72, starting at 60.
13. A key held down sounds once. A release ends the note that key started, whatever the octave is now. The same note held twice ends with the last of them.
14. With the pedal down releases wait until it comes up; striking a waiting note again sends its release first. `all` releases everything.
15. Default strength 84.

**Sending and hearing**
16. `createNoteGate().accept(note, receivedAt)`: rejects what is not a `PianoNote` (whole note 48 to 89, whole strength 0 to 127, finite `at`), time running backward by up to 2 s (by more it is a page loaded again, whose clock starts afresh), more than 20 strikes in any second of `at`, more than 40 in any second of arrival, and a release with no accepted strike before it. Never rejects the release of a strike it let through.
17. `createPlayback(0.3)`: `receive(note, now)` and `due(now, ahead = 0): { note, strength, when }[]`. The first note sounds 0.3 s after it came; the next ones keep the sender's distances. One that comes too late sounds at once and the rest move with it. After 2 s without notes the delay starts afresh.

**The melody**
18. `MELODY` is original: 24 to 40 notes `{ note, beats }` within 60 to 77, playable without changing the octave.
19. `createGuide()`: `next` (a MIDI note, or null when off), `hear(note)` moves on when the pitch class is right and ignores the rest, starts over at the end, `toggle()`.
20. `gamePiano(from, to)`: the game's own quiet piano, the melody slowed over soft broken chords, as `{ note, strength, at, seconds }` whose `at` is in [from, to); it loops, and the same span always gives the same notes.

**Pictures**
21. `pictureAt(slot, count, seed)`: slots 0 to count − 1 in order; then a new order for every further round, each picture once a round, never the same twice running (count > 1). −1 when count is 0.

**The look**
22. The street is cut into stretches of 11.2 m (8 s). Each holds one picture and one credit. Everybody passes the friends, the makers and the thanks; then each friend starts at another place in the list of artists, and the first out of the metro passes them all. Pictures hang in turn in a shop window, on a poster, in a bus shelter; whole, never cropped, in a pale mount.
23. The trolley's camera is used as it is. It cannot pass 292 m, so the drawing keeps its own origin and moves it back by whole stretches without a visible jump.
24. The home is a house front of its own that stands before the others at `doorX`, with the lamp, a door that opens and one dark window that lights up in the stage `light`.
25. The arcade with the piano is in Huu's street only, centred on x = 14.
26. Nothing in front of the lane may hide the friend (nothing taller than 0.5 m unless at most 0.4 m wide). Nothing blocky, no real brand, no address, no operator's logo.
27. Phones: at most 110 draw calls and 450,000 triangles anywhere, Huu's arcade and the home included.
28. No photo is kept: textures are made from the album's blobs when their stretch comes near, at most 1024 px, and freed after it. One that is missing or cannot be read is replaced by a made-up picture of the trip, taken inside the game (`public/pictures/trip/`), and by one drawn on a canvas if that file cannot be had either.

**The sound**
29. Everything is made in code: piano notes, wheels (louder with speed, silent at rest), the phone's buzz, the door. Friends hear Huu's notes softer, darker and with more echo. The game's piano comes in over 12 s and stops within 0.25 s when `pianist` becomes `huu`; nothing sounds in the stages `dark` and `words`.
30. The panel shows AZERTY letters, or the player's own when `navigator.keyboard.getLayoutMap` tells. On touch: one octave of large keys (do to do), several fingers, sliding from key to key, two octave buttons, a pedal button, a button to get up and one for the melody.
31. While seated every key of rule 12 is taken by the piano (`preventDefault`), and held notes end on blur.

## Tests

One at least for each of the rules 1 to 21, among them: six friends who leave the metro 24 s apart with random inputs all reach their door in the same step; 45 and 90 s; steps of 1/60 and 0.5 s agree. Client: samples finite, not silent, at the right pitch; the panel's keys and fingers; photos missing, broken, fewer than one; textures freed; every artist on the walls is in `CREDITS.md`; rule 23 without a jump; rules 26 and 27 from the real files; dispose.
