# Step 41g-1: Friday on the ground

Design: `docs/superpowers/specs/2026-12-24-friday-design.md`, sections "Day flow" to "Demo night", "With one to six friends" (ground rows), "Saving" and "Controls". This plan fixes files, names, numbers, rules and tests; the implementers write the code, tests first. The flight (41g-2) is being built apart, as pieces that nothing calls yet: do not wait for it and do not import it.

Playable result: after Wednesday the week goes to day 6. The alarm rings at 5:00 in a dark villa, the group dresses in 60 s, looks for its shuttle in the lanes until dawn, sees the glowing balloons with "The flight is coming soon", and is home at 11:00. Then the nap, the vibecoding, demo night at 19:00, and bed.

## Numbers checked against the code

- A day is 600 s for 15 h from 8:00: 11:00 is clock 120, 19:00 is 440, 23:00 is 600.
- A villa has 6 beds, 6 laptops, 6 sofa places (`spots` in `courses/villa.ts`); the board spot is at (-12, -4), near the sofa.
- `TIP_DODGE_SECONDS` is 1.5; the excuse has 2 s, with the same judging as Tuesday's tips (the time taken is measured on the device, checked by the server).
- Demo night for six: 6 × 20 s + 15 s vote + 8 s board, under 3 min.

## Task 1: rules and server

Files: `packages/shared/src/story/days.ts`, `week.ts`, `constants.ts`, `protocol.ts`; new `story/dressing.ts`, `story/shuttle.ts`, `story/ownGame.ts`, `story/demo.ts`; new `packages/server/src/room/friday.ts`; `story.ts`, `room.ts`, `server.ts`.

Constants: `DRESS_SECONDS = 60`, `DRESS_HORNS = [30, 10]`, `THROW_REACH = 6`, `THROW_ANGLE` (half angle, 45°), `THING_REACH = 1.2`, `THING_LIT = 3`, `LOST_CLOTHES_MAX = 2`, `SEARCH_SECONDS = 180`, `SEARCH_SMALL_SECONDS = 240`, `SHUTTLE_RADIUS = 6`, `SHUTTLE_HAPPINESS = 5`, `SHUTTLE_LATE_STOP = 15`, `BREAD_FOOD = 10`, `RIDE_SECONDS = 10`, `RETURN_CLOCK = 120`, `EARLY_TIREDNESS = 30`, `NAP_RATE = 2`, `NAP_MAX = 30`, `NAP_SECONDS = 10`, `GAME_RATE = 1.25`, `GAME_FAST = 1.5`, `GAME_DONE = 50`, `EVENING_CLOCK = 440`, `DEMO_NOTICE = 10`, `DEMO_SECONDS = 20`, `BUG_FIRST = 3`, `BUG_SECONDS = 2`, `CRASH_SECONDS = 2`, `CLAP_WANTED = 5`, `VOTE_SECONDS = 15`, `DEMO_BOARD_SECONDS = 8`, `WINNER_HAPPINESS = 15`, `VOTER_HAPPINESS = 5`.

Day 6 goals, in order:

| id | label | kind | venue |
|---|---|---|---|
| `shuttle` | Catch the balloon shuttle | `shuttle` (new) | `lanes` |
| `nap` | Take a nap | `nap` (new) | villa |
| `ownGame` | Vibecode your own game | `ownGame` (new) | villa |
| `demo` | Demo night | `demo` (new) | villa |

The modules are pure, without Rapier, each with `new…`, `step…` and a view:

- `dressing.ts`: `CLOTHES = ['top', 'trousers', 'jacket', 'shoeLeft', 'shoeRight']`, `SMALL_THINGS = ['sock', 'scarf', 'glove', 'sock2']`. A thing is `{ owner, kind, at: { place: number } | { floor: Vec3 } | { held: CharacterId } | { worn: CharacterId } }`. `missingAfter(things, present): Record<CharacterId, Thing kind[]>` is what the flight will read.
- `shuttle.ts`: which vehicle stands where, who has had bread, who called, time left.
- `ownGame.ts`: progress per friend, helpers.
- `demo.ts`: order, bugs, claps, boos, scores, votes, result.

Rules:
1. Sleeping on day 4 leads to day 6 with the toast "Thursday: the Ourika road is in the races". A week saved at day 5 opens on day 6. A day with no list still falls back as today.
2. Day 6 opens in the villa itself, at night, with the alarm: `storyState.dressing`. Beds, laptops, gate, shops and the other spots do nothing until the morning is over. The clock and the needs stop from the alarm to the return.
3. The 60 s count from the first tick on which every present friend has loaded, or 20 s after the first one has.
4. Use within 1.2 m of a thing: one's own is worn, another's is held (one at a time; a held thing is first put down). Use with a held thing in hand and no other within reach wears it over one's own look. Drop: a friend within 6 m and 45° in front gets it (his own is worn at once; a friend whose hands are full does not count), else it lies on the floor.
5. The dressing ends at 0 s or when no thing lies in the villa. What is held or worn by anyone is safe. Each friend's things left behind are lost, at most two of them (the first two in the order of `CLOTHES`); the small things of the design are added, four for a friend alone.
6. The lanes: six vehicles at six places. The right shuttle is never at the place nearest to the start; the other five are shuffled with the room's own `random`.
7. Use on a wrong vehicle does what the design says; bread once per friend. Use on the right one calls: a mark for everybody that stays. Without a call the goal cannot be done.
8. Done when every present friend is within 6 m of the called shuttle. In time: +5 happiness each. At 0 s the driver collects everyone by himself, and `late` is kept for the flight.
9. The ride is 10 s with nothing to do. Then the ending of part 1 for 6 s, the villa by day at clock 120, clear weather, everyone dressed, tiredness +30.
10. Nap: use on a bed or a lounger lies the friend down, moving gets him up; −2 a second, at most −30 a day; the goal when every present friend has lain 10 s in all. By night the bed is the usual bed.
11. Own game: 1.25 % a second at a laptop, 1.5 times for `sounile`, also as a helper; a second friend at the same laptop adds his speed to the owner's game; a third is refused. The goal is done when every present friend is at 50 %.
12. When every present friend has napped and is at 100 %, the clock becomes `max(clock, 440)`. From 440 the light is Tuesday's sunset.
13. Demo night: from 440 to 600, use of the board spot starts a 10 s notice, a second use cancels it. Then everyone is seated on the sofa, the clock and the needs stop.
14. The order is random with `huu` last. Bugs: 1 at 100 %, 2 from 75 %, 3 from 50 %, 4 below; the first at 3 s, the others evenly until 17 s, never two at once. An excuse is judged like a tip (`took` at most 2 s). Score: half progress, half the share of bugs answered.
15. Claps and boos: at most one a second each, only from the audience. +1 happiness to the presenter for each friend with 5 claps or more.
16. Vote for 15 s, not for oneself, the last choice counts, ends early when everyone has voted. Ties: the better score, then shared. A friend alone wins. +15 and +5 happiness. After the board the clock is 600 and it is night.
17. Not started before 600: the goal is missed.
18. Joining, leaving, reloading and pausing at each of these places: as "With one to six friends" says. A friend who reloads keeps what he wears, holds, has built and has voted.
19. Saving: nothing until the return; then after each goal, as step 47 does. A week reopened in the afternoon starts each game at 50 % if `ownGame` was done, else 0 %. A week reopened before the return starts at the alarm.
20. Messages from a client: `excuse { choice, took }`, `clap`, `boo`, `demoVote { for }`. Everything else goes through the existing use and drop inputs. Unknown or untimely ones are ignored, and all go through the existing rate limit.

Views in `storyState`: `dressing { left, things, waiting }`, `search { left, called, bread }` (`left` only in the last 30 s), `ride`, `ownGames { [friend]: percent, helping }`, `napped`, `demo { phase, presenter, t, bug, scores, votes }`. Whole seconds and whole percents only.

Tests, at least: each rule above; six, two and one friend; `luiz` alone; everybody leaving but one in every phase; a week saved at day 5; a group that does nothing reaches the bed; a press sent at the wrong time, twice, or by the presenter himself.

## Task 2: places

Files: `packages/shared/src/courses/villa.ts` (additions only), new `courses/dressingLayout.ts`, `courses/lanesLayout.ts`, `courses/lanes.ts`, `courses/index.ts`.

1. `DRESSING_PLACES`: at least 40 places on floors, beds, sofa, tables, chairs and the terrace of the villa, spread over the bedrooms, living room, kitchen and terrace; reachable on foot, 0.6 m apart or more, none in the pool or behind anything solid. A place is a position and a yaw.
2. Four loungers become spots of a new kind `lounger`. The villa's other ids, solids and hash stay the same; if a pinned hash covers spots, say so before changing it.
3. `lanes`: about 200 × 200 m, uneven ground, earth walls, olive groves, three gates, a closed grocery, the villa's gate at the start, and six vehicle places as in the design's sketch. Every place is reachable on foot; the nearest is 45 to 60 m from the start, the farthest 130 to 160 m along the lanes. No place is seen from the start through a straight lane, so that the glow leads and not the vehicle.
4. Vehicles, walls and trunks are solid. Nothing traps a player; a scripted walk reaches all six places.
5. One friend alone who visits all six in the worst order needs less than 240 s at a run.

## Task 3: the look

Files: new `packages/client/src/render/fridayThings.ts`, `lanesScene.ts`, `demoScreen.ts`, `torch.ts`; `villaScene.ts` (dark at 5:00, demo screen, cup).

1. The clothes as models one recognises at a glance, in each friend's colours and size, with a name that shows when lit within 3 m; worn, held and flying through the air. A friend in pyjamas, and in anything he has put on, his own or not.
2. Torches: one real light for one's own on phones, soft glows for the others. Dark, but never so dark that one cannot find the door: check it in pictures.
3. The lanes under stars, then deep blue, then pink over the search; earth walls, olive trees, lit windows far off, dust and moths in the headlights. Six vehicles: two kinds of minibus, a bakery van with bread, a truck with chickens that burst out, a taxi with a sleeping driver, sleepy tourists. The small balloon on the right door.
4. The ride's cut and the glowing balloons on the ground: use the balloon that exists.
5. The demo screen: six short shows as in the design's table, painted live on one texture, bugs as error boxes; the frozen screen; the cup.
6. Budgets: phone 110 calls and 450k triangles, desktop 180 and 1.2M, with players. Models CC0 or CC BY only, credited, no brands, nothing blocky.

## Task 4: the interface

Files: new `packages/client/src/ui/story/friday/`, `soundMap.ts`, `game.ts`.

1. The alarm on the phone's picture, the 60 s, what one still misses, the drop button large on a phone.
2. The radar mark after the call, the last 30 s, the late line.
3. The nap, the game's percent at the laptop, who helps whom.
4. Demo night: presenter's three excuses, clap and boo, the vote, the board.
5. Sounds: alarm, horn, engines idling, chickens, clapping and booing, crash. Everything heard is also shown.
6. Hidden and stopped during a pause; layouts at 1280x720, 844x340 and 667x375, clear of the fixed places of the phone's buttons.

## Order

Tasks 1 and 2 start together. Task 3 starts with the things, the torch and the demo screen, which need no layout. Task 4 follows task 1. Then: join, a scripted Friday in the browser, one short review, every check, pictures, roadmap, merge.

## My calls, to change if the owner wants

- The number and position of the places, the lanes' map and the vehicles' models.
- Calling is needed for the shuttle's goal, so that nobody finds it by standing near it unaware.
