# Step 41f-1: Wednesday's rainy morning and the traffic

Design: `docs/superpowers/specs/2026-12-24-wednesday-design.md`, sections "Day flow" to "End of part 1". This plan fixes files, names, numbers, rules and tests; the implementers write the code, tests first.

Playable result: day 4 starts at the rainy villa (breakfast, vibecoding together), the gate opens at 14:00, the group clears three blockages on foot while the driver squeezes past the queues, reaches the riad, sees "The massage is coming soon" and is home at 23:00 in the rain.

## Numbers checked against the code

- The day is 600 s for 15 h, so 14:00 is clock 240.
- The Lodgy is 1.76 m wide (`halfExtents.x` 0.88): every gap is at least 2.36 m.
- Nodes used: start (40, 290), gate (40, 50), north (40, -30), restaurantWest (-60, -30), avenue (-60, -120). The Lodgy starts at (43, 290) with yaw 0, heading to -z.
- Route: 320 m north, 100 m west on Rue du Safran, 65 m north on Rue des Lanternes: 485 m.
- The boulevard is 12 m wide. Its east half, x 40 to 46, less half the divider, leaves 5.85 m. A car (1.8 m) and the gap need 4.16 m. The other streets of the route are 9 m wide and one way.
- The way through the old roadworks (`QUARTER_WORKS`, z -22.5 to 40) is `QUARTER_STREET` wide, x 35.5 to 44.5, with 3 m pavements.

## Task 1: rules and server

Files: `packages/shared/src/story/days.ts`, `constants.ts`, new `story/jam.ts`, `protocol.ts`; new `packages/server/src/room/wednesday.ts`; `story.ts`, `room.ts`, `server.ts`.

Constants: `MIDDAY_CLOCK = 240`, `VIBE_TOGETHER_SECONDS = 10`, `VIBE_TOGETHER_HAPPINESS = 8`, `VIBE_TOGETHER_MAX = 6`, `APPOINTMENT_SECONDS = 180`, `APPOINTMENT_SMALL_SECONDS = 240`, `APPOINTMENT_SMALL_GROUP = 2`, `ON_TIME_HAPPINESS = 5`, `BLOCKAGE_SECONDS = 45`, `CALM_SECONDS = 3`, `CALM_REACH = 2`, `RIAD_STOP_SPEED = 0.3`, `RIAD_STOP_SECONDS = 1`, `RIAD_ENDING_SECONDS = 6`. `DOOR_RADIUS` and `GATE_NOTICE_SECONDS` are reused.

Day 4 goals, in order:

| id | label | kind | fields |
|---|---|---|---|
| `breakfast` | Hangover breakfast together | `spot` | spot kitchen, together, meal `nutellaCrepe` |
| `vibeTogether` | Vibecode together | `vibeTogether` (new) | spot laptop |
| `riad` | Get to the riad | `jam` (new) | spot gate, venue `jam` |

`story/jam.ts` exports pure rules without Rapier:
- `newJam(present: number): Jam`, `stepJam(jam, input: JamInput, dt): JamEffect[]`, `jamView(jam): JamView`.
- `JamInput`: the car's position and speed, each friend's `{ id, pos, seat, downed, using }`, which blockages have room (`clear: boolean[]`), `moving: boolean` (whether anyone may move yet).
- `JamEffect`: `{ kind: 'open', index, by: 'friends' | 'drivers' }`, `{ kind: 'calmed', who: 0 | 1 }`, `{ kind: 'agree' }`, `{ kind: 'arrived', late }`.
- `JamView`: `{ left: number; late: boolean; open: boolean[]; reached: (number | null)[]; calm: [number, number]; atDoor: CharacterId[]; stopped: boolean; ending: boolean }`, sent as `storyState.jam`, whole seconds only.

Rules:
1. Day 4 is rain for the whole day, whatever the lobby says: look `{ timeOfDay: 'midday', weather: 'rain' }`, and `{ timeOfDay: 'night', weather: 'rain' }` after the outing or at 23:00. A `lookOf(day, night)` helper replaces the direct uses of `EVENING` at the villa; Tuesday's result does not change.
2. Breakfast is the existing together meal, free. Ishan (`nandan`) gets the food values of `pizza` instead.
3. `vibeTogether` is done when every present friend has had a laptop session at the same time for 10 s without a break. One friend alone counts.
4. While every present friend is at a laptop, a vibecoding tick gives 8 happiness instead of 5, for at most six ticks a friend a day. Tiredness as today.
5. When both morning goals are done the clock becomes `max(clock, 240)`. The gate's use before 240 answers "The appointment is at 14:00"; from 240 it is Tuesday's 5 s notice, cancelled by a second use. At night nobody leaves.
6. The clock and the needs stop from the gate until the group is home. The world is built like Tuesday's drive: no enemies, fuel burn, coins or random items, a first-aid kit each, `holdDowned`, the same rules for downed friends, reloads, seats kept and restarts. What Tuesday already does is moved to `room/drive.ts` and used by both; the tests of `room.tuesday.test.ts` stay as they are.
7. The appointment runs from the first tick the group can move: 180 s, or 240 s when one or two friends are present at that moment. It is fixed then.
8. A blockage counts as reached when the Lodgy's front is within 12 m of it. It opens when it has room (props) or both men are calm (the argument), or 45 s after it was reached. Opening is for good, also after a restart at a checkpoint.
9. Calming: holding use within 2 m of a man for 3 s, by one friend; letting go starts it again. Two friends can calm one man each. Luiz's complaint within 5 m of either man calms both at once.
10. The goal is done when the Lodgy has stood in the marked place (under 0.3 m/s for 1 s) and every present friend is on his feet within 15 m of the door. The attendant takes the car then: it cannot move any more, and nothing is paid.
11. On time: +5 happiness for each present friend. Late: nothing is lost, and the week remembers nothing (41f-2 adds that).
12. After 6 s with the riad in view the group is at the villa at 23:00, at night, in the rain. The goal is saved by step 47's rule, so a reopened evening is a night at home.
13. The gate leads to the riad again when a reopened day has `riad` pending and the clock is past 240 (as `restaurant` on day 3).

Tests (`story/jam.test.ts`, `story/days.test.ts`, `room.wednesday.test.ts`):
- T1 the day's goals, their readiness, and old saves of day 4 open as a morning.
- T2 the 10 s together with one, two and six friends; a break starts them again; a friend who joins without a laptop stops them.
- T3 the bonus: 8 for six ticks, then 5; 5 when one friend is not at a laptop.
- T4 the clock's jump, never back; the gate before and after 240, the notice cancelled, and at night.
- T5 the look: rain at the villa by day and night, the lobby's look untouched on other days, Tuesday's unchanged.
- T6 the appointment: 180 and 240, fixed at the start, stopped by a pause, late and on time.
- T7 each blockage opened by friends and by the drivers after 45 s; Luiz's complaint; two men at once; still open after a restart.
- T8 the end: one friend missing at the door, one downed, one still seated, and all there.
- T9 a scripted week from the morning of day 4 to its night with one and with six friends.
- T10 reloading in the car, on foot, while calming and while down; the driver leaving.
- T11 save and reopen after each goal.

Existing tests that change: the pinned lists of goal kinds and days in `days.test.ts` and `protocol.test.ts`.

## Task 2: the street, its queues and its blockages

Files: new `packages/shared/src/courses/jamLayout.ts`, `courses/jam.ts`, `packages/shared/src/jamQueue.ts`; `courses/index.ts`, `course.ts`, `world.ts`, `quarterLayout.ts`.

The course id is `jam`, theme as `quarter`. It shares the quarter's ground, blocks and solids, without the two fences and with open paving in place of the works, plus:
1. **Closed sides:** barriers 0.4 m thick across Avenue des Remparts on both sides of (40, 50), Rue du Safran east of (40, -30), Rue des Lanternes south and north of the riad's stretch (z -22 and z -106), and Boulevard des Orangers south of z 302. Nobody passes: they are 3.5 m high for collisions and look like police barriers, vans or market stalls.
2. **Divider:** x 39.85 to 40.15 from z 300 to z 56, 0.9 m high, 3.5 m for collisions.
3. **The riad:** a new named block on the east side of Rue des Lanternes, x -52.5 to -36, z -103 to -85, 9 m high. The door is at (-52.5, -94) on the pavement. The marked place is x -59.5 to -55.7, z -100 to -88. If a parcel there would leave a sliver under 4 m, move the block's edge to the parcel's and record it.
4. **Checkpoints:** the start, and one after each blockage, spawning in the free lane, 8 m beyond.
5. **Blockages** (`course.jam.blockages`), each with two fixed flanking vehicles that leave a way 2.9 m wide, and the props in it:
   - `scooter`: boulevard, z 175, one prop `scooter`.
   - `cart`: the old roadworks, z 5, one `cart` and three `crate`.
   - `argument`: Rue du Safran, x -15, two men standing 1.6 m apart.
6. A blockage has room when a strip 2.36 m wide and 4 m long through its way holds no prop.
7. Until it is open, a collider that only the Lodgy meets closes the way: the car cannot shove the props aside. Friends walk through.
8. When the drivers clear it, the props left in the way are set down at the kerb beside it, never on a friend: a place is taken only when nobody stands within 1 m.
9. `course.jam` also holds `door`, `stop` (box), `queues` and `marker` (the riad's place on the map).

`jamQueue.ts` replaces `traffic.ts` in this course and fills the same `TrafficSnapshot`, so that the feed, the client's vehicles and their honks work unchanged:
10. At most 24 vehicles in three queues: z 268 to 190 (9), z 160 to 20 (9), and z -12 to x -2 round the corner (6). Cars, scooters and one carriage a queue, on alternating sides of the way in groups of three, so that the driver has to change sides twice a queue. Between a group on one side and the next on the other there are at least 9 m.
11. Beside every vehicle a gap of at least 2.36 m stays free over the whole range it creeps through.
12. A queue creeps: up to 3 m forward at 1.2 m/s, then stands 4 to 8 s by a seeded draw. It stops at a friend or the Lodgy closer than 1.5 m. When its blockage opens, it moves up 12 m and stands again.
13. The Lodgy's contact is Tuesday's: damage by the existing rule, a long honk, no money. Friends are pushed aside, never hurt, by a creeping vehicle.
14. Map data for the client: the marker is visible to everyone from the start.

Tests (`jam.test.ts`, `jamQueue.test.ts`, `world.jam.test.ts`):
- T1 no overlap between solids, queues, props, the divider and the barriers; the start is free.
- T2 every gap measured along the route, at every place a queue can stand.
- T3 a scripted Lodgy drives from the start to the stop with the blockages open, without touching anything, in the rain.
- T4 the Lodgy at full power does not pass a closed blockage, nor any barrier or the divider; a walker does not leave the route.
- T5 one friend alone pushes each scooter, cart and crate out of the way in under 30 s.
- T6 a scripted group of six arrives in under 180 s, and one friend alone in under 240 s.
- T7 the drivers' clearing with a friend standing in the way.
- T8 the same seed gives the same queue; cost under Tuesday's traffic cost, lowest of five runs.
- T9 `quarter` itself is unchanged: the pinned hash of its boxes and lanes.

Changed while building (the real geometry):
- No barrier at z -22 on Rue des Lanternes: the street ends at Rue du Safran and a block already closes it.
- Front bumpers of the queues at z 197, z 30 and x 7, so that a queue can creep and move up 12 m without reaching its blockage. The third queue's rear stands at z -17.
- Between groups: 14, 30 and 15 m. At 11 m the scripted Lodgy could not change sides.
- A queue creeps at most 6 m in all while its way is shut, in steps of 1 to 3 m.
- A vehicle's middle is 0.975 m from the middle of the way.
- The collider of a shut way runs from wall to wall (to the divider on the boulevard), pavements included.
- A queue honks only when a friend or the Lodgy keeps it from moving.
- `World` also has `jamClear()`, `openBlockage(index, by)` and `holdVehicle()` for the room.
- When a way opens, by friends or drivers, what lies in the car's path up to 10 m past it is set at the kerb (and again after a restart).
- No way round a queue: bollards (`jam.bollard`, 1.5 m apart) along both kerbs from the start to x -22 on Rue du Safran. Walkers pass between them, the Lodgy does not.
- The two 9 m streets are narrowed to 5.85 m along the driver's left kerb by stalls (`jam.stall`) and badly parked cars (`jam.parked`). So the middle of the way, the cart and the argument are at x 41.575 and z -31.575, not x 40 and z -30.

## Task 3: the look

Files: new `packages/client/src/render/jamScene.ts`, `riadFront.ts`, `villaRain.ts`, `laptopScreens.ts`, `jamPeople.ts`; `quarterScene.ts`, `villaScene.ts`, `quarterLight.ts`, `modelManifest`, both `CREDITS.md`.

1. **The rainy villa:** a grey sky, drops running down the big windows, wet stone and pool rings, warm lamps indoors, the rain's sound at 35 % indoors.
2. **Breakfast:** crêpes with a chocolate jar without a brand, one pizza at Ishan's place, a silver teapot and glasses. The friends stand and walk slumped for the first 60 s of the day; the controls do not change.
3. **Six laptop screens**, one drawn canvas of 256 x 160 each at 4 frames a second, only within 12 m: slop villa (`rafael`), villa zombie (`sounile`), b roll (`nandan`), nestore (`alexander`), nsfw x technoguy (`luiz`, title and a dancing robot only) and Lodgy Co-op (`huu`).
4. **The street by day in the rain:** the quarter's scene with a day look, overcast, wet asphalt with cheap reflections of lamps and brake lights, puddles, umbrellas over the people on the pavements, market stalls at the closed sides. The old roadworks are a finished new street with a ribbon still on one lamp.
5. **Blockages:** a stalled delivery scooter with a box, a tipped fruit cart with its three crates and about 60 rolling oranges (instanced, picture only), a taxi driver and a carriage driver waving their arms, with speech bubbles.
6. **The riad's front:** sand-pink polished wall, a carved cedar door between two lanterns and olive trees, the sign "Riad Aïe Aïe". Behind the open door a glimpse of the courtyard: blue light from the pool, a banana tree, towels on the railing. Tuesday's attendant stands at the marked place with an umbrella.
7. Models: Sketchfab first, most downloaded that is usable, CC0 or CC BY, credited, logos neutralised, and nothing plain or blocky. The owner's photos are looked at only, never copied.
8. Budgets, measured at five views: desktop 180 draw calls and 1.2 M triangles, phone 110 and 450 k. No new real light on phones.

Tests: the scene builds for both profiles within budget, every model is in the manifest and both credits files, no name of a brand in the texts, `quarterScene` tests unchanged.

Pictures for the owner: the villa's living room and kitchen in the rain, six screens, each blockage, a queue from the driver's seat, the riad's front; desktop and phone.

## Task 4: the interface

Files: new `packages/client/src/ui/story/jamUi.ts`, `jamModel.ts`; `game.ts`, `spots.ts`, `ui/story/quarterMap` (tourist map), `audio/soundMap.ts`.

1. The time left to the appointment at the top; under 30 s it turns red, then "Late, but they are waiting".
2. The marker to the riad for everyone, in the world, on the compass and on the map.
3. One line for the next thing to do, by role: the driver "Squeeze past the queue", the passengers "Clear the way: the scooter" and so on, with the drivers' 45 s as a thin bar once the blockage is reached.
4. Beside a man arguing: "Hold F: calm him down" with a ring; on a phone the use button. "Out of the car, the riad is on the right" at the end, with who is at the door as on Tuesday.
5. At the villa: how many friends are at a laptop ("4 of 6 are vibecoding"), and the gate's line before and after 14:00.
6. The card "The massage is coming soon" over the view through the riad's door.
7. Everything stops and hides during a pause, and fits 1280x720, 844x390 and 667x375 without overlaps.
8. Sounds: rain on the roof of the car, honks, the two men (mumbled, no words), oranges, the door.

Tests: the model's lines for each role and state, the times' texts, the layout test at the three sizes, the pause.

## Order and models

Tasks 1, 2 and 3 run at the same time on their own branches from `main`; the names in tasks 1 and 2 are fixed here for that. Task 4 starts when task 1 is in. Then: join, a scripted Wednesday in the browser, one short review, every check, pictures for the owner, `ROADMAP.md` to `needs sign-off`, merge. Implementers and the reviewer are Sonnet agents.

## My calls, to change if the owner wants

- The gate opens at 14:00 also when the morning goals are undone, as the design says; a reopened day follows step 47's saves and not "starts again from that morning", which the design wrote before step 47 was built.
- The blockages stop the car itself, so that the driver cannot simply push the props away.
