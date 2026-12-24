# Step 41e-1: Tuesday, the day and the drive

Spec: `docs/superpowers/specs/2026-12-23-tuesday-design.md`, sections "Day flow" to "End of part 1", "Joining, leaving and saving" and "Controls". Where this plan is silent the spec decides; where both are silent, stop and ask.

Four tasks run at the same time. **Each file has one owner**; nobody edits another task's files. The names below are fixed: build against them before the other side exists.

| Task | Owns |
|---|---|
| 1 Rules and server | `shared/src/story/*`, `shared/src/protocol.ts`, `server/src/room/*`, `shared/src/courses/villa.ts`, `villaSolids.ts` |
| 2 Quarter and traffic | `shared/src/courses/quarter*.ts`, `courses/index.ts`, `shared/src/traffic.ts`, `shared/src/world.ts`, `course.ts` |
| 3 Quarter's look | `client/src/render/quarter*.ts`, `render/traffic*.ts`, `modelManifest.ts`, `courseModels.ts`, `CREDITS.md` (both), new files under `public/` |
| 4 Interface | `client/src/game.ts`, `main.ts`, `client/src/ui/**`, `client/src/input/**`, `client/src/net/**`, `render/villa*.ts`, sound |

`shared/src/index.ts`: append your own exports only. `ROADMAP.md`: nobody but the main session.

## Constants (`story/constants.ts`, Task 1)

| Name | Value |
|---|---|
| `GYM_BEAT_SECONDS`, `GYM_BEAT_WINDOW` | 1.3, 0.2 (either side of the beat) |
| `GYM_REPS_EACH`, `GYM_REPS_MIN` | 20 per present friend, 5 |
| `GYM_HEALTH`, `GYM_TIREDNESS` | +10, +10, once a day |
| `POOL_STAY_SECONDS` | 5 |
| `FLOAT_TIREDNESS_PER_SECOND`, `FLOAT_HAPPINESS_PER_SECOND` | −1, +0.5; day limits −30, +10 |
| `CANNONBALL_HAPPINESS`, `CANNONBALLS_A_DAY` | 2, 5 |
| `SUNSET_CLOCK` | 440 (19:00 on the 600 s day from 8:00 to 23:00) |
| `GATE_NOTICE_SECONDS` | 5 |
| `LOST_SECONDS`, `LOST_PROGRESS` | 120, 50 m by road |
| `PARK_ANGLE`, `PARK_HOLD_SECONDS`, `PARK_CLOCK_SECONDS`, `PARK_NEAR` | 10°, 2, 90, 15 m |
| `KNOCK_PRICE`, `KNOCK_MAX`, `KNOCK_GAP_SECONDS` | 50, 200, 2 |
| `ATTENDANT_PRICE`, `ATTENDANT_PARKS_PRICE`, `ATTENDANT_WRONG` | 20, 50, 0.25 |
| `CLEAN_PARK_HAPPINESS` | 5 |
| `DOOR_RADIUS` | 15 |
| `EVENING_END_SECONDS` | 8 (the "coming soon" view before the villa) |

## Shared types

- `SpotKind` gains `'gym'` and `'pool'`. `GoalDef.kind` gains `'gym'`, `'pool'` and `'drive'`; `minigame` gains `'quarter'`.
- `STORY_DAYS[3]`: `workout` "Work out together" (gym), `pool` "Pool until sunset" (pool), `restaurant` "Find the restaurant" (drive, spot gate, venue `quarter`). The restaurant has no `after`: the gate opens by the clock.
- `StageMessage` and the lobby message gain optional `timeOfDay` and `weather`; when present they replace the lobby's for that world, also for someone who joins or reloads during it.
- `BuiltCourse` gains `quarter?: { bay: Box; bayYaw: number; door: Vec3; neighbours: number[]; lanes: TrafficLane[] }`; `neighbours` are indices in `walls`.
- `TrafficLane { id: string; points: [x: number, z: number][]; closed: boolean; kind: 'car' | 'scooter' | 'carriage'; speed: number; yields: { at: number; to: string[]; from: number; until: number }[] }`: `at` is where it gives way, `to` the lanes it gives way to, `from`/`until` the stretch of those lanes that must be free.
- `TrafficSnapshot { id: string; kind: TrafficLane['kind']; x; y; z; yaw; speed; honk?: true; hit?: true }`; the world snapshot gains `traffic?: TrafficSnapshot[]`.
- `WorldEvent` gains `'knock'` (the vehicle touched a parked neighbour; at most one per `KNOCK_GAP_SECONDS`) and `'honk'` (`pos`).
- `World` gains `parkVehicle(pose: Pose): void` (sets it down at rest) and `giveItem(playerId: string, kind: ItemKind): boolean`.
- `quarterLayout.ts` exports `QUARTER_ROADS: { nodes: Record<string, [number, number]>; edges: { id: string; from: string; to: string; width: number; name: string; closed?: true }[] }`, `roadDistance(x, z): number` (m by open road to the restaurant's bay), `QUARTER_BLOCKS`, `QUARTER_LANDMARKS`, `QUARTER_SIGNS`, `QUARTER_SOLIDS` and `QUARTER_BOUNDS`. Everything solid is in these lists; Task 3 draws from them and adds nothing solid itself.
- Client messages: `beat { place: string }`, `float { on: boolean }`, `attendantParks`. The server's `storyState` gains `gym?: { done: number; goal: number; mine: Partial<Record<CharacterId, number>> }`, `pool?: { stayed: CharacterId[] }`, `sunset?: true`, `gateOpen?: true`, `leavingIn?: number` and `drive?: { help: boolean; parked: boolean; clock: number | null; knocks: number; offer: boolean; signal: 'left' | 'right' | 'back' | 'forward' | 'stop' | null; atDoor: CharacterId[]; ending: boolean }`. New server message `splash { playerId; pos }`.

## Task 1: rules and server

New pure modules with their tests: `story/gym.ts`, `story/pool.ts`, `story/parking.ts`, `story/drive.ts`, and `payCashThenBank` in `week.ts`.
1. Six gym places in the pavilion, each a `gym` spot of radius 0.8 clear of every solid: two treadmills, bench, rack, two mats. Two friends cannot hold one place.
2. A `beat` counts when its sender stands at that place, is not down, and at least `GYM_BEAT_SECONDS − 2 × GYM_BEAT_WINDOW` have passed since their last counted one. Presses off the beat are dropped by the client and never sent.
3. The target follows the number present; reps are never lost. Done needs the total and `GYM_REPS_MIN` from every present friend. The reward is given once.
4. "In the water" is feet below −0.3 inside `VILLA_POOL_RECT`. Floating needs the water, `float on` and no movement. The day's limits hold however often it is started.
5. A cannonball is entering the water from above the lawn's height at 2 m/s downwards or more. The limit of five is for the happiness, not for the splash.
6. The pool goal is done when every present friend has reached 5 s; then the clock is raised to `SUNSET_CLOCK` if it is lower. Sunset also comes by the clock alone. `gateOpen` follows sunset. Before it the gate answers with a toast "The evening starts at sunset".
7. Using the gate starts `GATE_NOTICE_SECONDS` with a toast; using it again cancels. Leaving marks nothing: undone goals are missed at the end of the day.
8. The drive runs with the day clock and the needs paused, at night in clear weather, with no fuel burnt, no enemies, guns, coins or items. Every friend gets one first-aid kit on arrival, and so does a friend who joins during it, once.
9. A friend down for `STORY_DOWN_LOSE_SECONDS` real seconds loses the day; nobody left standing puts everyone on his feet at the last checkpoint after 5 s and does not lose it. Someone alone is that second case.
10. Help is shown from the start with one friend present; otherwise after `LOST_SECONDS` without the best `roadDistance` falling by `LOST_PROGRESS`. It stays.
11. Parked: every wheel in the bay, within `PARK_ANGLE` of the kerb line in either direction, stopped for `PARK_HOLD_SECONDS`. The 90 s start the first time the car is within `PARK_NEAR` of the bay.
12. The payer is the friend in the driver's seat at that moment, or the last one who sat there. Cash first, then bank, never under zero; it sets `lastSpend`.
13. A clean park gives every present friend happiness. After 90 s `offer` is true; `attendantParks` from the driver costs 50 in place of 20 and calls `parkVehicle`; it is never a clean park.
14. The attendant's signal is computed from the car's pose every 1.5 s; a seeded one in four is wrong. A wrong one is never "stop" while the car is about to touch something.
15. The goal is done when the car is parked and every present friend is within `DOOR_RADIUS` of the door, on foot, not down. Then `ending` for `EVENING_END_SECONDS`, and the group is at the villa at 23:00, at night, with "Go to bed".
16. At 23:00 without having left: night as on any day.
17. A friend joining during the drive gets a free seat, else stands beside the car. A saved week holds nothing new.

Tests: one at least per rule; a whole Tuesday by script with six and with one friend; joining and leaving in the gym, on the drive and while parked; the attendant's way; a downed friend with the clock paused; Sunday and Monday unchanged.

## Task 2: the quarter and its traffic

Metres, x east, z south. The skeleton; bends and small streets are the builder's, distances within 10 %.

| Node | x, z | |
|---|---|---|
| start | 40, 290 | the Lodgy, heading north |
| gate | 40, 50 | junction at the ramparts; the way north is closed by roadworks |
| west corner | −200, 50 | |
| roundabout A | −200, −120 | west one of the pair; the casino stands south of it |
| roundabout B | −130, −120 | |
| big roundabout | −130, −255 | north, the park south-east of it |
| avenue | −60, −120 | |
| restaurant west | −60, −30 | |
| **bay** | 60, −30 | the restaurant is on the north side of this street |
| tower north | 60, −180 | |
| tower | 240, −180 | mosque tower and gardens, outside view only |
| east corner | 240, 50 | |

Routes from the start: west by A and B, about 1,000 m; east by the tower, about 1,000 m.
1. `roadDistance(start)` is 950 to 1,200, and closing either route leaves the other one open at 1,200 or less. No open road passes the roadworks.
2. Streets are 9 m (two lanes) and avenues 12 m; pavements 0.12 m high that the Lodgy can climb and leave. Slopes up to 3 %, the ground uneven in gardens and the park.
3. Everything outside is closed by blocks, walls and gates. A flood of the car from the start reaches every road and comes back; a flood on foot reaches every open place and comes back; no way onto a roof or a wall.
4. Checkpoints at the start and the three roundabouts, each facing along the road.
5. The bay is 6.5 × 2.4 m on the north kerb between two parked cars, both solid. A scripted Lodgy parks in it from both directions without a knock; if it cannot, make it 7 m and say so.
6. A street sign at every junction on both sides, placed off the road. Names are invented and plausible.
7. **Traffic** (`traffic.ts`): `createTraffic(rapier, physics, lanes, seed)`, moved in the server's world only, 24 vehicles whatever the number of players: about 14 cars, 7 scooters, 3 carriages, at 8 to 11, up to 8 and 2.8 m/s. Bodies are kinematic boxes in the animals' collision group.
8. They keep a time gap of 1.2 s and 2 m at rest, brake for the Lodgy, people on foot and each other, and honk after 2 s of waiting, at most every 4 s.
9. At a roundabout the one inside goes first; a waiting one gets a gap at least every 10 s. No deadlock in 10 simulated minutes with the Lodgy parked across a roundabout exit for 60 s of them.
10. Blocked for 20 s and no friend within 60 m or facing it within 120 m: it is taken away and comes back on a free stretch out of sight.
11. Hit by the Lodgy: the existing impact damage to the car, none to the people in it; the vehicle stops 3 s with `honk`, then goes on. A friend on foot hit above 2 m/s is pushed and hurt by the existing impact rule.
12. Cost: at most 1 ms a tick for traffic with six players, measured.
13. In each snapshot a player is told of vehicles within 150 m, and of the others twice a second. Keep the message under the existing snapshot limit.

## Task 3: the quarter's look

At night, to the art pass standard: nothing blocky or plain, uneven, rich. Desktop 300 draw calls and 1.2 M triangles, 8 MB of new files; phone 180, 500 k and 4 MB. Near blocks in full, far ones simple, as in `soukLod.ts`.
1. `createQuarterScene(course, { lite, flat })` returns `{ group, update({ camera, now, parked, signal }), dispose }`; `createTrafficView(scene, { lite })` returns `{ update(traffic, now), dispose }`; `createStrollers(...)` inside the quarter scene walks people on the pavements, who step aside. Night lamps are glows and light worked into the ground's colours, never real lights on phones.
2. Every solid of the layout is drawn within 10 cm of its box, and nothing that looks solid is without one.
3. Grand hotels with lit windows and palms, garden walls with bougainvillea, the red ramparts, the park, the tower seen from nearly every street, the casino's lit front ("Casino Thé à la Menthe"), the restaurant's blue and red courtyard behind its door ("Palais Jade Mahalle"), roadworks with lamps and barriers, street lamps along every road.
4. Signs are readable at 20 m on a phone, in French and Arabic; have the Arabic checked letter by letter against a font rendering.
5. Models: CC0 or CC BY, the most downloaded usable ones; hotels, cars, scooters, a horse carriage, lamps, trees. Logos and number plates removed. Two expensive parked cars with parody names. The attendant in a yellow vest shows `signal`.
6. No model, name or joke at the mosque's expense. No real business name.
7. A picture sheet from the running game: start, each roundabout, the tower, the casino, the restaurant, the bay from above, the driver's view, and four on the phone.

## Task 4: the interface

1. **Beat button**: one ring that closes on the beat, seen and heard, `use` on the keyboard and a large thumb button; pressed within `GYM_BEAT_WINDOW` it sends `beat`. It must be reusable in 41e-2 (`ui/story/beatRing.ts`, with its own clock).
2. The gym: total and own reps; each friend does the exercise of his place, seen by the others.
3. The pool: holding use in the water floats him on his back for everyone; a cannonball has a splash, a sound and drops on the screen of friends within 3 m. A line shows the day's limits when reached.
4. Sunset at the villa: light, sky and windows change over 3 s without a reload.
5. **Tourist map** (`ui/story/touristMap.ts`): key M or a button, for everyone but the seated driver; streets, names, landmarks, the restaurant circled; no car. It closes when he takes the wheel. Drawn from `QUARTER_ROADS`.
6. The radar shows friends and traffic within its range. The marker to the restaurant appears only with `help`.
7. **Parking view** from above starts by itself within 12 m of the bay, and a button switches it; the bay, the wheels and the 90 s are shown; knocks and what they cost; the attendant's offer.
8. The end: the courtyard from the door with "The dinner is coming soon".
9. Per-world `timeOfDay` and `weather` from the stage and lobby messages, everywhere the lobby's are read today.
10. Hook up `createQuarterScene` and `createTrafficView` (Task 3); until they exist use a stub in `game.ts`. Engine, honk, splash and beat sounds, original or CC0/CC BY.
11. On a phone every new button lies in the thumb areas, over none of the existing ones, at 667 × 375 and 844 × 390.

## Joining

Order: 2 and 1, then 4, then 3; the main session joins, plays a scripted Tuesday in the browser, and runs every check. The look, the feel of parking, traffic and the beat are the owner's to judge: the step ends at `needs sign-off`.
