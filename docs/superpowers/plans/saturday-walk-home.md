# Saturday, part 2: the walk home (a piece that stands alone)

> **Replaced on 2027-01-01** by [the walk home with Huu's piano](saturday-walk-home-piano.md), as the owner chose. This street is removed; its made-up pictures of the trip and its reader of the credits file live on there.

Spec: `docs/superpowers/specs/2026-12-24-saturday-design.md`, "The walk home", "Afterwards", "The private album". The owner asked for a short plan and no wait for a go-ahead.

**In:** the street, the walk, the suitcase, the credits on the walls, the photos, the door, the phone, the light, the last words.
**Out:** the metro, the lobby afterwards, sound, and every connection to the game. No existing file changes, except the two credits files for the new models. The side camera (`render/trolley/laneCamera.ts`) is not on `main`: this branch stands on pull request 64, which has it.

## Files

`packages/shared/src/story/walkHome/`: `constants.ts`, `street.ts` (what hangs where), `walk.ts` (pace, time, phases), `index.ts`.

`packages/client/src/render/walkHome/`: `shared.ts` (the way to the rules until `@lodgy/shared` exports them), `creditCards.ts`, `cardArt.ts` (the cards drawn on canvases), `streetPictures.ts` (album or made-up pictures as textures), `streetAssets.ts`, `streetLight.ts`, `dawn.ts`, `streetSky.ts`, `streetKit.ts`, `streetBays.ts` (the buildings), `street.ts` (the bays around the walker), `walker.ts` (figure and suitcase), `walkCamera.ts`, `walkScene.ts`, `walkOverlay.ts` (phone, black, last words), `walkDemo.ts` with `packages/client/walk-home.html` (development only).

New files: `packages/client/public/models/paris/fountain.glb`, `packages/client/public/pictures/trip/{1..8,group}.jpg` (taken inside this game).

## Rules

```ts
// constants.ts
WALK_SPEED = 1.3; HURRY_SPEED = 1.7;  // m/s
WALK_ACCEL = 2.6;                     // m/s2
IDLE_SECONDS = 20; LAST_SECONDS = 45;
BAY = 5.2;                            // m, 4 s of walking
DOOR_FIX_SECONDS = 20;
BUZZ_SECONDS = 2.5; GROUP_SECONDS = 8; ENTER_SECONDS = 3; LIGHT_SECONDS = 3; DARK_SECONDS = 2; WORDS_SECONDS = 5;
LAST_WORDS = 'Le mal est fait.';

// street.ts
type BayContent = { kind: 'metro' } | { kind: 'credit'; n: number } | { kind: 'photo'; n: number };
bayAt(i: number): BayContent;          // 0 and below: metro; odd: credit (i-1)/2; even: photo i/2-1
bayX(i: number): number;               // the bay's middle, i * BAY
photoAt(n: number, count: number, seed: number): number;

// walk.ts
type WalkPhase = 'street' | 'buzz' | 'group' | 'enter' | 'light' | 'dark' | 'words' | 'done';
interface Walker { id: CharacterId; x: number; speed: number; facing: 1 | -1; idle: number; door: number | null }
interface WalkHome { clock: number; riding: CharacterId[]; walkers: Partial<Record<CharacterId, Walker>>; endAt: number | null; seed: number }
interface WalkView { x: number; speed: number; facing: 1 | -1; alone: boolean; door: number | null; phase: WalkPhase; phaseSeconds: number; left: number | null; seed: number }
newWalkHome(options: { riding: readonly CharacterId[]; seed: number }): WalkHome;
leaveMetro(home, id): void;            // walks out of the metro
dropRider(home, id): void;             // left the game before his stop
joinStreet(home, id): void;            // came in once the carriage was empty
stepWalkHome(home, dt, moves: Partial<Record<CharacterId, number>>): void;   // move: -1 to 1
walkView(home, id): WalkView | null;
phaseAt(sinceEnd: number): { phase: WalkPhase; seconds: number };
```

1. State is plain data (it can be saved and sent). A step that is not called is a pause.
2. A walker starts at x 0. His speed eases to `move * WALK_SPEED` at `WALK_ACCEL`; he can stop and turn back, never below 0. Input that is not a number counts as 0; it is held to -1..1.
3. After 20 s without input he walks on at `WALK_SPEED` by himself (`alone`), until there is input again. A friend who is away gives no input, so his figure walks on and he comes back to it.
4. `endAt` is null while somebody rides. When the last rider leaves or is dropped, `endAt = clock + 45`. It is set once: nobody who joins later moves it. A rider who is dropped has no street. If nobody rode at all, the first to join starts the 45 s.
5. **The door.** With at most 20 s left, a walker without a door gets one, at the bay nearest to `x + WALK_SPEED * left`, and at least bay 1. Until then the street has no end. The door stands past the edge of every screen when it is placed 26 m away.
6. **Together.** Once he has a door, the pace needed is `need = (doorX - x) / left`. Walking forward he goes at `need`, held to `HURRY_SPEED`. When `need` reaches `HURRY_SPEED` he goes at it whatever the input (`alone`), so everybody is at his door at `endAt`, to the millimetre, even one who stood still or turned back.
7. **Phases**, by the time since `endAt`, the same for all: buzz 2.5 s, group 8 s, enter 3 s, light 3 s, dark 2 s, words 5 s, then done. No input counts any more. One who joins during them stands at a door at once.
8. **Photos.** `photoAt` gives the order of the file names the first time through; each later time another order, shuffled from the seed, never the same photo twice running (when there are two or more). Count 0 gives -1.
9. **Credits.** Card 1 and 2: the six friends, three each, under `CHARACTER_NAMES`, in `CHARACTER_IDS` order; 3: who made it; 4: the tools; 5 on: the artists, read out of the served `CREDITS.md` (`"Title" by Artist`), each once, eight a card. After the last card the walls stay bare. So the last one out, with 45 s, still sees cards 1 to 5. Without the file: cards 1 to 4 and one that says the full list is in the menu.
10. **Pictures.** The list is `album.photos()`, or the eight made-up pictures if it is empty. A photo that is null or cannot be read is replaced by a made-up one. The group photo falls back to `group.jpg`. Album pictures are drawn at 1024 px at most, their textures and bitmaps freed when they are out of sight, and never put in a data URL, storage or a log. Pictures keep their proportions; a frame takes theirs.

## Drawing

11. The street is one lane at z = 0 with today's side camera, 9 m high. The camera's own lane ends at 300 m, so it is given a fixed place and moved with the walker by a parent.
12. Pavement from z -2.6 to 1.4, a kerb, a cobbled road up to the camera. Façades at z -2.6: pale stone, courses, cornices, tall windows with shutters and iron railings, a zinc roof with chimneys, all with rounded or moulded edges. Every sixth bay or so is a gap (garden wall, side street) that shows the dawn sky and far roofs.
13. Photos hang in turn in a shop window, on a framed poster and on a bus shelter's panel, each softly lit, at least 2 m high or wide. Credits are painted on the walls, readable on a phone.
14. Lamps are still lit. The sky and the light go slowly from blue to peach during the walk.
15. The door bay: a door at the ground floor and a window above it, dark until the light goes on.
16. Nothing over 0.5 m stands in front of the lane unless it is at most 0.4 m wide.
17. Phones: at most 110 draw calls and 450,000 triangles, anywhere.
18. The phone with the group photo fills the screen's height; tilted slightly, buzzing first. Reduced motion: no buzz shake.
19. No real brand, no operator's logo, no personal name.

## Tests

- `street`: rule 8 and the bays. `walk`: rules 1 to 7, one test each at least; six friends leaving 24 s apart and playing differently (walks, stands, turns back, comes late, goes away) are all at a door at the same step; the first walks almost 3 min, the last 45 s.
- `creditCards`: rule 9 with the real file; no address or licence text on a card. `streetPictures`: rule 10 with made-up blobs. `walkOverlay`: words, phases, clean-up.
- `walkScene`, with the real models: rules 15, 16 and 17 along 300 m and at the door, no figure hidden, dispose frees everything, nothing breaks without files.
