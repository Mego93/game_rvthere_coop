# Saturday, part 1: the side view and the trolley run (pieces that stand alone)

Spec: `docs/superpowers/specs/2026-12-24-saturday-design.md`, "The side view" and "The trolley run". The numbers not repeated here are the spec's. The owner asked for a short plan and no wait for a go-ahead.

**In:** the walking lane and its camera, the five areas and their obstacles, pushing, Luiz's balance and stomach, the plane's clock, 1 to 6 friends, the look.
**Out:** the drive, the car return, the lounge videos, the flight, and every connection to the game (`game.ts`, `story.ts`, `days.ts`, messages, `client/src/ui`, the airport scene, `ROADMAP.md` are not touched). Only new files; what must be connected is listed in the pull request.

## Files

`packages/shared/src/story/trolley/` (rules, no DOM):

| File | Holds |
|---|---|
| `constants.ts` | every number |
| `lane.ts` | the lane's data: areas, floor heights, obstacles, platforms, bottles, bumps, toilets; `floorAt(x)`, `slopeAt(x)` |
| `luiz.ts` | `stepBalance`, `botLean`, `addNausea` |
| `clock.ts` | `flightSeconds(present)`, `callsBetween(before, after, limit)`, `CALL_LINES` |
| `run.ts` | `newRun(options)`, `stepRun(run, dt, step): RunEffect[]`, `runView(run)`: the whole game but the physics |
| `sideWalk.ts` | `sideInput(side)`: today's movement (`stepWalk`) held to one lane |
| `laneWorld.ts` | `createLaneWorld(rapier, options)`: statics, moving solids, friends; one call to `step` a tick |
| `index.ts` | the public names |
| `laneTestHelper.ts` | a scripted group, for the tests and the page below |

`packages/client/src/render/trolley/` (drawing): `laneCamera.ts`, `laneArrows.ts`, `laneBatch.ts`, `laneLight.ts`, `laneSigns.ts`, `laneKit.ts` (rounded shapes), `laneCrowd.ts` (travellers), `laneSet.ts` (what stands still), `laneMovers.ts` (what moves), `lanePeople.ts` (friends, Luiz, staff), `laneScene.ts`, `laneAssets.ts`, `laneOverlay.ts` (clock, stomach, tilt, arrows), `shared.ts` (the way to the rules until `@lodgy/shared` exports them), and a page of its own for playing it without the game: `packages/client/trolley.html` with `trolleyDemo.ts` (development only, not in the build).

## Rules

**Lane**
1. x runs from 0 (lounge) to 300 (plane), up is y, the lane is z = 0, the camera stands at +z. Areas: lounge 0 to 50, duty-free 50 to 110, belts 110 to 180, walkways 180 to 245, jet bridge 245 to 300.
2. The floor is 2 m high in the lounge, falls to 0 over the ramp (36 to 44), and rises to 2.4 m over the jet bridge (250 to 290). The trolley starts at 8 and is at the plane at 294.
3. Movement is `stepWalk` with the yaw set to face left or right; z is held at 0. Friends do not collide with each other.
4. Higher ways stand behind the lane and are one-way: a friend lands on one from above and passes in front of it from below. Three levels (about 1, 2 and 3 m); no step up is over 1 m, no gap over 3 m. They never stop the trolley.

**Pushing**
5. `use` within 1.2 m of the handle takes it; `use` again, or a jump, lets go. A pusher is carried by the handle.
6. Speed: 0, 2.5, 3.2, 3.2 m/s for 0, 1, 2, 3 or more; on a slope one goes at half speed. Pushers may also pull back. Pushers in opposite directions cancel out.
7. Speed changes at 3 m/s². A trolley nobody holds brakes at 6 m/s² and stays, on slopes and belts too. Letting go above 2 m/s, or running into something closed above 1.5 m/s, is a hard stop.

**Obstacles** (one press, or a hold)

| id | Stands at | Control | Opens by |
|---|---|---|---|
| ramp | 36 | 45.6 | press |
| tower-1, tower-2 | 65 to 69, 90 to 94 | far side, 69.7 and 94.7 | hold 1.5 s |
| belts | 126 | 168 | press |
| shutter-1, -2, -3 | 196, 214, 232 | 1.4 m past each | press |
| case-1 to -4 | 258, 265, 272, 279 | the suitcase itself, either side | hold 0.6 s |

The trolley's front stops 0.75 m before what is closed, which leaves room for a friend between them.

8. Belts run toward the group at 2 m/s, with two gaps of 1.6 m between the three; the switch turns them round and closes the gaps. The walkways carry at 1 m/s. Both add their speed to a trolley that is pushed forward.
9. The suitcases roll down at 2 m/s once a friend or the trolley enters the jet bridge, and come to rest at their places, or against the trolley, which is one bump and nothing more. The next ones then stop behind it, 1.4 m apart.
10. An obstacle is reached when the trolley's front is within 1.2 m of it; 45 s later the staff open it, wherever the trolley is by then. What is open stays open.
11. A friend below the lane, or more than 60 m from the trolley, is beside it after 2 s.

**Luiz**
12. Tilt −1 to 1. Bumps, and running into something, kick it, slopes and belts shake it. It rights itself up to about 0.6 and falls slowly beyond. At 1 the trolley is over for 3 s and nobody can push.
13. The stomach follows the spec's table. A smooth stretch is 5 s of moving without a bump, hard stop or tip.
14. At 100 the nearest toilet that no closed obstacle cuts off lights up. With the trolley within 1.5 m he goes in for 8 s and is back at 30. There is one in each area: 22, 77, 121.5, 208.4, 247.
15. A friend picks up a bottle by touching it and carries one; `use` within 1.5 m of the trolley hands it over. Luiz's player takes the one he passes with `use`.
16. Nobody plays Luiz: `botLean`, which never tips.

**Clock**
17. 240 s, or 300 s with one or two friends present; a group that shrinks to two gets the 300, and never loses them again. A call whose moment comes round again is made again.
18. Calls at 120, 60 and 30 s left, at 0, and every 30 s after. 180 s after departure a member of staff opens everything and pushes at 3.2 m/s; the run then ends whoever is there.
19. Done when the trolley and every present friend are at the door. On time: the effect carries +5 happiness.
20. Luiz alone: the staff push from the start at 2.5 m/s. When the trolley waits at a lever, a switch or a button he opens it with `use`; the towers and the suitcases open after 5 s.

**View**
21. The camera shows 9 m of height at the lane, so 16 m at 16:9 and more on a phone held sideways; on a narrower window it keeps 16 m of width. It follows the friend with a small lead, and the floor rather than each jump.
22. Nothing taller than 0.5 m stands in front of the lane unless it is at most 0.4 m wide.
23. Phones: at most 110 draw calls and 450,000 triangles anywhere on the lane with six friends, Luiz and everybody else in the picture.

## Tests

- `lane`: floor heights and joins; every platform reachable by jumps of at most 1 m up and 3 m across; every bottle reachable; a toilet in each area; no obstacle's control out of reach.
- `run`: each rule from 5 to 20, one test each at least.
- `laneWorld`, with real physics and scripted friends: six, two, one (not Luiz) and one (Luiz) reach the plane in time; a group that does nothing still gets there; a friend crouches under a shutter and cannot walk under it standing; the towers can be climbed; one-way platforms.
- `laneCamera`, `laneArrows`: rule 21, arrows only for what is out of the picture.
- `laneScene`: rule 22, rule 23 (from the real files), nothing solid drawn where the rules have none, no brand name, credits for every model, dispose.
- `laneOverlay`: the clock's and the stomach's words.
