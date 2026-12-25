# Step 41g-2: Friday, in the air (pieces that stand alone)

Spec: `docs/superpowers/specs/2026-12-24-friday-design.md`, section "41g-2: in the air". Its rules apply in full; this plan only adds names, numbers and choices.

**Goal:** the flight's rules, its world and its look, tested and drawable on their own. Another session connects them.

**Limits**
- New files only. Nothing is imported by an existing file. `game.ts`, `story.ts`, `days.ts`, `protocol.ts`, `index.ts`, `packages/client/src/ui` and `ROADMAP.md` are not touched.
- No new third-party model: envelopes, baskets, clothes, land and sky are made in code; people are the existing CC0 human. So no credit changes.
- Phones: at most 110 draw calls and 450k triangles for the whole picture, six friends included.
- Units, axes, yaw and tick as in the spec's Conventions (-Z ahead, yaw 0 looks along -Z).

## The choice the spec left open

The landscape moves, the group's balloon does not. The basket's floor stays at x 0, z 0; only its height changes, by level. Each stop's balloons stand round the origin and are solid at that stop only. During a ride the old balloons drift astern, the new ones pass below from ahead and rise to their places, and the land slides by.

## Task 1: layout, bodies, course

`packages/shared/src/story/flightConstants.ts`, `packages/shared/src/courses/balloonLayout.ts`, `packages/shared/src/courses/balloonMotion.ts`, `packages/shared/src/balloonBodies.ts`, `packages/shared/src/courses/balloon.ts`, with a test file beside each (except constants).

**Constants** (`flightConstants.ts`): `LEVEL_HEIGHT` 2.5; `BASKET` `{ halfX: 1.5, halfZ: 2, wall: 0.9, opening: 2 }`; `TOP_RADIUS` 2; `DECK_HALF` 1.25; `GAP_MAX` 4.5; `CLEARANCE` 0.5; `STOP_SECONDS` 70, `STOP_SECONDS_FEW` 90 (one or two friends); `TAKEOFF_SECONDS` 30; `RIDE_SECONDS` 15; `SUNRISE_SECONDS` 45; `BOARD_SECONDS` 12; `PHOTO_AT` 20, `PHOTO_SECONDS` 5; `TOUCHDOWN_AT` 38, `TIP_AT` 41 (all in s into the sunrise); `LATE_PENALTY` 15; `GAS_SECONDS` 20; `HORN_AT` 10; `BURN_WARN` 1, `BURN_MOVE` 3; `PILOT_WAIT` 3; `BAG_SIZE` 2; `GRAB_RANGE` 1.8; `BURNER_RANGE` 1.4; `SEE_RANGE` 10; `HOME_HAPPINESS` 2; `TEA_HEALTH` 60; `FALL_HEALTH` 15; `RIDE_HEALTH` 10; `CHUTE_SECONDS` 8; `FALL_LINE` -17 (y); `HELP_SECONDS` 4, `HELP_RANGE` 1.6; `UP_HEALTH` 30; `SOLO_UP_SECONDS` 5; `LIFT_DELAY` 5; `REWARD_ALL` 10, `REWARD_HALF` 5; `GARMENTS` = `top trousers jacket leftShoe rightShoe sock secondSock scarf glove`, type `Garment`.

**`balloonLayout.ts`** exports
- `FlightPlace { id; kind: 'low' | 'high'; level; x; z; yaw; tourists: 0 | 1 | 2 }`, `FlightStop { levels; start; arrival; gas; places; jumps: [string, string][] }` (`'@'` is the basket; a jump is listed in the way out), `FLIGHT_STOPS` (frozen, four):

| Stop | levels / start / arrival / gas | places `id kind level x z` | jumps |
|---|---|---|---|
| 1 | 1 / 0 / a / g | a low 0 6.5 0; b high 0 12.75 0; c low 0 -6.5 0; d high 0 -12.75 0; g low 0 19 0 | @a ab bg @c cd |
| 2 | 2 / 1 / a / g | a low 1 6.8 0; b high 1 13.35 0; j low 1 17.56 -5.02; k high 1 21.77 -10.04; c low 0 -6.8 0; d high 0 -13.35 0; g low 0 -17.56 5.02 | @a ab bj jk @c cd dg |
| 3 | 3 / 2 / a / g | a low 2 7.6 0; b high 2 14.75 0; n low 2 19.35 -5.48; m high 2 23.94 -10.95; c low 1 -7.4 0; d high 1 -14.55 0; e low 0 0 7.6; f high 0 0 14.75; g low 0 -4.6 20.23 | @a ab bn nm @c cd @e ef fg |
| 4 | 3 / 2 / a / g | a low 2 7.6 0; b high 2 14.03 -3.76; h low 1 17.57 2.98; i high 1 17.67 10.35; j low 0 11.46 13.24; f high 0 3.93 12.8; e low 0 -0.16 7.9; c low 1 -7.4 0; d high 1 -14.75 0; g low 1 -19.47 5.63 | @a ab bh hi ij jf fe e@ @c cd dg |

  A deck's `yaw` faces the place it is reached from. Every deck has tourists: 2 on `b`, 1 on the others.
- Profiles, `[radius, y]` from the bottom up, y 0 where feet stand: `LOW_PROFILE` = [1,-15] [1,-13.9] [0.7,-13.8] [0.8,-11.8] [2.2,-10.4] [3.6,-8.9] [4.6,-7.2] [5,-5.6] [4.85,-4.4] [4.2,-3] [3.2,-1.55] [2,0]; `HIGH_PROFILE` = [1.25,-0.25] [1.25,0] [1.1,3.3] [1.9,4.6] [3.3,6.2] [4.4,7.9] [5,9.9] [4.8,11.4] [4,13] [2.5,14.3] [0,15]; `GROUP_PROFILE` = [2.5,-0.3] [2.5,1] [1.3,5] [2.6,6.6] [4.4,8.7] [6.1,10.9] [7.2,13.1] [7.6,15.2] [7.3,17.3] [6.3,19.2] [4.7,20.8] [2.6,21.7] [0,22]. `radiusAt(profile, y)`, 0 outside.
- `levelY(level)`, `placeOf(stop, id)`, `placePos(place): Vec3`, `gapBetween(a, b)` (edge to edge, `'@'` allowed), `placeAt(stop, basketY, pos): string | null` (`'@'` within the basket's floor plus 0.3 m, a top within `TOP_RADIUS` + 0.6, a deck within its square + 0.35; feet within 0.6 m of its height).
- `PILOT { x: 1.1, z: 1.55, yaw }` (a corner, facing in), `BASKET_SPOTS` (six places to sit, at least 0.6 m apart, clear of the pilot and the walls), `liftSpots(place): Vec3[]` (six on a top, at least 0.6 m apart), `touristSpots(place): { x; z; yaw }[]` (one in the middle, two 0.35 m either side of it).
- `landingSpot(stop | null, basketY, pos, velocity): { pos: Vec3; place: string } | null`: steps a jumper's fall under `GRAVITY` from now and gives where the feet first meet a standing place; null when they miss. For the ring.

**`balloonMotion.ts`**: pure functions of a part's name, s into it and its length; both sides use them.
- `parachuteAt(t, basketY, spot, still): Vec3`: comes down from 24 m above the basket along the free corner (-x, -z), 10.5 m out, then slides in under the envelope and over the wall to `spot`; t from 0 to `CHUTE_SECONDS`. It sways up to 0.5 m; `still` (reduced motion) takes the sway away.
- `journeyAt(part, t): { travel: number; climb: number }`: m of land gone by, and m of air under the basket. Climb 0 to 85 in the take-off, 85 until the landing begins at sunrise s 26, 0 from `TOUCHDOWN_AT` on. Travel grows in the take-off (60), in each ride (170) and in the sunrise (200), eased at both ends, and stands still at a stop.
- `strangersOffset(part, t, coming: boolean): Vec3`: in a ride the old stop's balloons go astern together, z 0 to +280 in the first 8 s; the new ones start at y -60, z -220, are under their places by s 9 and rise straight up from there, all together, to 0 at the ride's end; eased, still at both ends.
- `liftOffset(sinceRide): Vec3`: the balloon that carries those left behind goes the same way, stretched over `RIDE_SECONDS + LIFT_DELAY`, so it is always below and behind the others.
- `tipAt(t): number`: the basket's tilt (rad) after touchdown: two small bumps, then to 1.35 at `SUNRISE_SECONDS`.

**`balloonBodies.ts`**: `createBalloonBodies(rapier, physics)` returns `BalloonBodies { setStop(stop: FlightStop | null, absent?: readonly string[]); setBasket(y: number): number /* how far it moved, for the riders */; setGates(shut: boolean); setLanded(on: boolean); handles(): ReadonlySet<number>; dispose() }`. Used by the server's world and by the client's predictor alike.
- B1 The basket is one fixed body with a floor, eight corner walls that leave `opening` m free in the middle of each side, and the pilot (capsule, radius 0.25). `setBasket` moves it whole.
- B2 `setGates(true)` puts an unseen barrier round the whole basket, 2.2 m high, for the walls alone can be jumped. Shut whenever the balloon is not at a stop.
- B3 A top is the convex hull of `LOW_PROFILE` from y -5.6 up, 20 sides, so the cloth past the flat crown is too steep to stand on. A deck is a box 0.25 m thick, turned by `yaw`, with a capsule (radius 0.22) per tourist. Nothing above a deck is solid.
- B4 `absent` places are not solid (the lift's balloon before it arrives).
- B5 Collision groups as ground statics in `statics.ts`. A change is seen by the queries of the same tick (as `settle.ts` does it): settled in `setStop`, `setGates` and `setLanded`, not in every `setBasket`, which happens each tick of a move.
- B6 `setLanded(true)` lays 40 m of sand under the basket and opens the gates.

**`courses/balloon.ts`**: `balloon: BuiltCourse` made with `buildRoom` ids `balloon`, label "The balloon", with no floor of its own round the origin, start in the basket, `killPlaneY` -60. Not registered.

**Tests**
1. Every gap of every jump (true distance, decks turned) is from 2.5 to `GAP_MAX`; at stop 1 at most 3.1.
2. No two balloons of a stop come nearer than `CLEARANCE`, nor any balloon to the group's at any height from level 0 to the top level (walls counted as a rectangle). Nor in a ride: old, new, lift and group, every 0.1 s, never touch.
3. Jumps never go up; a deck is only reached on its own level; no drop passes one level, but from the basket.
4. Places per stop: 5, 7, 9, 10. Each stop's gas is on a top on no path to a deck.
5. Every place's way home: from each deck, following jumps (either way on one level, else down only) reaches a top that touches the basket.
6. At stops 1 and 2 each deck needs at most one level change of the basket from the start level, there and back.
7. The parachute's way (a canopy 2 m in radius, 4 to 6 m over the feet, let go as he slides in) touches no envelope and no deck at any stop and basket level, and ends at the spot.
8. Rapier: a body that walks as `stepWalk` does makes every jump, both ways where level, taking off 1 m before the edge, and lands on the place; also from the edge itself. The stick is held toward the place and let go once past its near edge; a tourist may stop him.
9. Rapier: a friend standing in the basket stays on its floor (within 5 cm) through a move up and a move down, when his feet are moved by what `setBasket` returns.
10. Rapier: he cannot leave with the gates shut, walking or jumping; he slides off the shoulder of a top.
11. `landingSpot` agrees within 0.4 m with the landing of a jump whose stick is held; asked again each tick it follows a braked one, and is null for a jump that misses.
12. The predictor's and the server's use are the same function: two worlds given the same calls give the same walk.
13. `createWorld` runs the course for 5 s with a player held up by the bodies.

## Task 2: the rules

`packages/shared/src/story/flight.ts`, `flight.test.ts`, `flightBot.test.ts`. Same shape as `dinner.ts`: a plain state, a step that returns effects, a view.

```ts
type FlightPart = 'takeoff' | 'stop1' | 'ride1' | 'stop2' | 'ride2' | 'stop3' | 'ride3' | 'stop4' | 'sunrise' | 'board';
interface MissingThing { id: string; owner: CharacterId; garment: Garment }
interface FlightFriend { id: CharacterId; pos: Vec3; grounded: boolean; health: number }
newFlight(opts: { missing: readonly MissingThing[]; late?: boolean; rand: () => number }): Flight
stepFlight(f, dt, friends: readonly FlightFriend[]): FlightEffect[]     // friends = those present, in join order
takeBurner(f, id) / leaveBurner(f, id) / burn(f, id, way: 1 | -1) / grab(f, id, what: string) / help(f, id, other: CharacterId | null): boolean
basketY(f): number
flightPose(f, id): { pos: Vec3 } | null    // where a friend is held: under a parachute, lifted, or down
flightView(f, viewer: CharacterId): FlightView
flightBoard(f): FlightBoard
type FlightEffect =
  | { kind: 'part'; part } | { kind: 'health'; id; health } | { kind: 'happiness'; id; amount }
  | { kind: 'back'; thing; owner; garment; by } | { kind: 'gas'; by } | { kind: 'grabbed'; id; what }
  | { kind: 'fall' | 'down' | 'up' | 'left' | 'arrived'; id } | { kind: 'phrase'; id: 'huu' }
  | { kind: 'place'; id; pos } | { kind: 'burner'; way; by: CharacterId | 'pilot' }
  | { kind: 'horn' | 'photo' | 'touchdown' | 'board' | 'done' | 'lost' }
```

- F1 The flight owns health from a friend's first step; a `health` effect carries the new value. On first sight anyone under `TEA_HEALTH` is raised to it.
- F2 Parts follow the table in the spec. A stop's length is set when it begins: `STOP_SECONDS_FEW` for one or two present, less `LATE_PENALTY` at stop 1 when `late`.
- F3 Things are shuffled, then dealt to the stops in turn (counts differ by at most one), then to that stop's decks in turn.
- F4 Aboard = inside the basket's floor, feet from 0.3 m under to 1.5 m over it, so a hop keeps him aboard. Whoever is aboard, grounded and not down hands over his bag: `back`, `HOME_HAPPINESS` to the owner if present; gas adds `GAS_SECONDS`.
- F5 `grab`: up, grounded or in the air, at a stop, within `GRAB_RANGE` of the thing's place (a deck's middle or a top's), bag not full. Gas takes one place in the bag.
- F6 The burner: aboard, not down, within `BURNER_RANGE` of the middle, and free. It is let go when he is no longer aboard, goes down or leaves the game. `burn` works at a stop only, one level at a time, not beyond the stop's levels (at the top or bottom, or while one runs, it returns false): `burner` effect now, still for `BURN_WARN`, then `BURN_MOVE` to the level (eased).
- F7 When no friend who is up is aboard, for `PILOT_WAIT` s running, the pilot burns toward the level of the friend who has been outside longest and stands on a place, level after level without waiting again. Held friends do not count as outside.
- F8 `horn` once per stop as the time left passes `HORN_AT`; again if gas took it above and it passes again.
- F9 At zero, after the bags of those aboard are handed over, every thing of this stop that nobody carries is lost, so is a gas bottle nobody carries, a burn is broken off, and the basket glides to the next stop's start level over the ride. A friend neither aboard, down nor under a parachute is `left`: held on his `liftSpots` place of the next stop's arrival place plus `liftOffset`, set down there (`arrived`, `place`) `LIFT_DELAY` s after that stop begins; that place is absent until then only if somebody is on it. What he carries, a bottle included, now has the arrival place as its home.
- F10 After stop 4 he comes down by parachute instead, no fall counted and no health lost, and what he carries counts when he lands.
- F11 Falling: feet below `FALL_LINE` at a stop, not held. `fall`, a count, `FALL_HEALTH` less (not under 0), the bag back to its homes, `phrase` for Huu, then `CHUTE_SECONDS` on `parachuteAt`, then `place` at his spot in the basket. Whether he goes `down` is settled at the fall (0 health) and happens as he lands; no ride's health changes that.
- F12 Down: held at his spot. A friend who is up, aboard and within `HELP_RANGE`, and has called `help`, brings him `up` with `UP_HEALTH` after `HELP_SECONDS` running; `help(f, id, null)`, moving away or falling starts it over. Two helpers are no faster.
- F13 All present down at once: `lost`, once, and nothing after it. With one friend present: up by himself after `SOLO_UP_SECONDS` the first time, `lost` the second. From the sunrise on nobody goes down and nothing is lost: who lands with 0 gets `UP_HEALTH`.
- F14 If friends left in this step and all who remain are down, they all get up with `UP_HEALTH` and nothing is lost; that does not use up the lone friend's one free time.
- F15 Each ride's end gives `RIDE_HEALTH`, up to 100, to each friend neither down nor about to be.
- F16 A friend who leaves: his things are out of the count wherever they are; what he carried goes home; the burner is free. A friend who joins: `place` in the basket, nothing to fetch. The first step's friends are placed too.
- F17 Sunrise: everyone down gets up; `photo` at `PHOTO_AT`, `touchdown` at `TOUCHDOWN_AT`, and at `TIP_AT`, as the basket starts to tip, a `place` on the sand beside it for each; who joins later is placed there too. Nothing can be grabbed or burnt.
- F18 The board: per friend present, things fetched, falls and what is still missing; `bestDressed` = the fewest missing, `mostAir` = the most falls, none when nobody fell (each a list, ties share). `REWARD_ALL` to everyone if nothing is missing, else `REWARD_HALF` if at least half came back; things of friends who left do not count. `done` after `BOARD_SECONDS`.
- F19 `flightView`: part, time left (`left`), stop number, level, basket height and where a burn is (`burn: { way; by; warn: boolean } | null`), who holds the burner, per friend state (`up chute down lift`), s left or progress of help, health, falls, garments still missing and what is in the bag; things seen: all of this stop's for the burner's holder, else those within `SEE_RANGE`, each with place and level; gas likewise; absent places; `drift` (part and t for `balloonMotion`). No random state and no unseen thing's place is in it.
- F20 Effects never name a friend who is not present.

**Tests:** one or more per rule, named after it, for one, two and six friends where it differs. Then `flightBot.test.ts` with Rapier, the bodies and `stepWalk`:
1. For each stop and each deck, a friend alone, with the pilot, fetches a thing there and is home before the time (90 s) is up; also within 70 s.
2. Alone, with six things to fetch, one flight from take-off to `done` brings back all of them with no fall.
3. The gas of each stop can be brought home by a friend alone.
4. Six friends, 24 things, with one at the burner: the flight ends with `done` and all of the things back, or the test reports what the bots missed (at least 20).

## Task 3: the look's parts

All in `packages/client/src/render/flight/`, each with a test. `shared.ts` re-exports what the look needs from the new shared files by relative path, so that connecting them changes one file.

- `cloth.ts`: `clothAtlas(lite): THREE.DataTexture` with eight balloon designs painted in code, soft-edged, no lettering or logo, and one plain white cell; `clothCell(i)`.
- `balloonShapes.ts`: `strangerBalloon(kind, design, lite)`, `groupBalloon(lite)`: one geometry each with uv in the atlas, vertex colours, and an attribute `sway` that is 0 on everything a friend stands on and all it hangs from, rising to 1 at the far end of the cloth. The profiles are the shared ones: rounded gores that bulge between their tapes, a skirt, ropes at the corners, a burner with two coils, woven wicker with a padded rim; low ones carry a wicker basket under them and a sewn ring round the flat crown. `balloonMaterial(atlas)` with uniforms `time`, `calm` (reduced motion) and `glow`, so that a burner lights its cloth from inside.
- `flame.ts`: the burner's flame, a soft additive shape and a halo, `set(strength)`.
- `dawnSky.ts`: `dawnLook(d)` for d from 0 (deep blue, a pink line) to 1 (the sun well over the ridge): colours, sun direction and colour, ambient, fog, exposure, as `Look` from `conditions.ts`; `createDawnSky(lite)`: a dome, the sun with its glow, thin streaks of cloud, a few last stars; `dawnAt(part, t)`: 0.0 to 0.45 in the take-off, when the sun touches the horizon, on to 0.8 by stop 4 and 1 in the sunrise.
- `flightLand.ts`: `createFlightLand(lite)`: rolling stony desert, dry river beds, tracks, palm groves, fields, a few earth villages with rounded walls, the snowy Atlas on the horizon under the sun, and small far balloons. `update(journey, seconds)`. A flat sandy field where the balloon takes off and where it lands. Seen from 85 m and from the ground.

**Tests:** triangles within budget (group's balloon 14k, a stranger 7k on desktop, 4k on phones; land 120k on desktop, 60k on phones), crown at the profile's height, `sway` 0 within 1 m of every standing surface, shared normals on the cloth (nothing faceted), the look's numbers finite and monotonic in brightness, the land flat within 5 cm under the basket at both ends, no canvas needed.

## Task 4: the scene and its pictures

Same folder: `garments.ts` (nine soft shapes, `garmentGeometry(garment)`), `wearing.ts` (`touristLook(base, things)`: the owner's top, trousers and jacket colours on the tourist; scarf, glove, sock and shoe as models on his bones), `flightPeople.ts` (pilot with tea, tourists with phones who wave), `flightProps.ts` (parachute, blanket, rucksack, gas bottle, landing ring, name tags over the things a viewer can see), `flightScene.ts`:

```ts
createFlightScene(options: SceneOptions & { calm?: boolean }): FlightScene
interface FlightScene { group: THREE.Group; look(): Look; update(args: { view: FlightView; seconds: number; dt: number; camera: THREE.Vector3; friends: { id; pos; yaw; velocity; grounded }[]; self: CharacterId | null }): void; dispose(): void }
```

`scripts/perf/flightBaseline.html`, `flightBaseline.mjs`, `flightBaselinePage.js`, `flightViews.js` in the way of `storyBaseline`: draw calls and triangles per view on desktop and phone, and pictures with `SHOTS=<dir>`. Six friends stand in the scene in every view.

**Tests:** draw calls and triangles counted at every stop with six friends in each state, phones at most 110 and 450k; a stranger's balloon stands where the shared layout says; what a friend wears again leaves the tourist; `calm` stops the sway; everything made is disposed.

Pictures go to `docs/pictures/flight/` as JPEG, desktop and phone.

## Check at the end

`npm test`, `npm run typecheck`, `npm run build`, a review of the whole branch, the pictures looked at one by one, then the pull request with the list of what must be connected. Feel and looks are the owner's to sign off.
