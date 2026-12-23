# Step 43a3: the airport terminal as a play space

Design: [round 4](../specs/2026-12-22-round4-design.md), step 43a3. Our own floor plan and a Marrakech look; no other game's map is copied. Ends at `needs sign-off`.

The front of the terminal (z -24, exits at x -30, 0, 30) and everything in front of it stay. The building grows backwards, gets a second floor, and an apron with an airliner is added behind it.

## Floor plan (x, z in m; the exits are at z -24; y is the floor)

| Zone | x | z | y | Content |
|---|---|---|---|---|
| Main hall | -40..40 | -24..4 | 0 | Double height. Information desk (0, -6), café (14..30, -14..-4) with counter and tables, check-in desks, flight board, seats, palms in pots |
| Passport hall | -12..12 | 4..26 | 0 | Players start at (0, 22). Four booths in a row at z 13 with lanes at least 1.6 m wide, queue belts before them |
| Baggage hall | -40..-12 | 4..26 | 0 | Two belts, trolleys, stairs to the lounge, staff door to the apron |
| Duty-free | 12..40 | 4..26 | 0 | Shelves 1.6 m high in rows with aisles at least 1.8 m, a till, a book corner and a sweets corner |
| Lounge (mezzanine) | -40..40 | 4..26 | 4 | Over the three rooms: sofas, bar, toilets block, gate desk, a gallery edge at z 4 with a 1.1 m rail over the main hall |
| Jet bridge | 6..9 | 26..56.3 | 4 to 3.5 | Closed tube with windows |
| Airliner cabin | -24..10 | 56.3..59.7 | 3.5 | Nose to +x. Aisle at least 1.2 m between seat rows, galley at both ends |
| Apron | -110..110 | 26..100 | 0 | Baggage carts, fuel truck, cones, floodlights, wing and engines over it |

- `TERMINAL` becomes z -24..26, height 8. `NORTH` becomes 100. The slab of the lounge is 0.3 m thick (ceiling of the rooms 3.7 m).
- **Openings.** Wall z 4: gaps x -29..-23, -4..4, 23..29. Wall x -12: gap z 17..21. Wall x 12: gap z 17..21. Back wall z 26: ground door x -31..-29; upstairs door x 6..9. Every way through is closed above by a lintel (`ARRIVAL_WALL_BOXES.lintels`, `EXIT_HEAD`, `DOOR_HEAD`): front exits from 3.6 to 8 m; the five inner gaps from 3.0 to 3.7 m (a jumping player's head reaches 2.71 m); staff door from 2.6 to 8 m; upstairs door from 6.5 to 8 m. The plane's doors reach its ceiling.
- **Stairs**, rise 0.25, tread 0.5, 4 m wide:
  - baggage hall to lounge: x -38..-34, foot z 22, top z 14, slab open over it;
  - lounge to main hall, west: x -38..-34, top z 4, foot z -4;
  - the stopped escalator, east: x 34..38, top z 4, foot z -4.
- **Aircraft stair**, rise 0.25, tread 0.55, 1.6 m wide: door in the far side of the cabin at x -22, a 1.05 m landing from z 59.7 and 14 treads down to z 68.45 (the set B stair model).
- Cabin inside x -24..10, z 56.3..59.7, ceiling 5.7 (2.2 m headroom); its walls are centred on z 56.15 and 59.85. Hull belly from 2.4 m over the apron.
- Wing underside at least 2.4 m over the apron (3.0 m built); two engines and the landing gear are solid.
- The two crates' stacks and the roadblock of the old service road move to stay clear of the new walls and routes.

## Routes (`ARRIVAL_ROUTES`, points carry their own y)

1. `taxi`: start, passport lanes, z 4 centre gap, main hall, centre exit, then as now.
2. `carpark`: start, baggage hall, stairs, lounge along the gallery, escalator down, right exit, then as now.
3. `service`: start, baggage hall, stairs, lounge, jet bridge, cabin, aircraft stair, round the apron under the wing, (48, 40), (56, 20), (100, 20), then as now.

Extra links: duty-free joins passport hall and main hall; the staff door joins baggage hall and apron; the west stairs join lounge and main hall. So the routes cross in the main hall and in the baggage hall, and no room is a dead end.

## Rules

1. The course contract stays: id `arrival`, `finishBy: 'players'`, its goals, story only. Stops, car park, rental and finish do not move.
2. Everything solid that can be seen is solid in `shared`: walls, slab, rails, counters, shelves, belts, booths, sofas over 0.5 m, seats rows, plane hull, gear, engines, trucks. Small goods and lamps are not.
3. `dressMap` stays out of the building, the bridge and the plane. The inside is composed by hand in `terminalLayout.ts`.
4. Pickups: ammo in the duty-free and in the cabin besides the two outside; a health kit behind the café counter, if story courses allow pickups of that kind.
5. Enemy events: 6 per route on its walk line (18), never within 25 m (straight line, so also walked) of the start, none in the cabin's aisle ends. `EnemyEvent.at` gains an optional `y` for the upper floor.
   - Pacing, on courses with `enemyNav` only (others as before). An event fires by straight distance to the friends on foot, never by `along`: one is within `ENEMY_PACE_RANGE` 35 m, none closer than `ENEMY_PACE_MIN` 14 m, none under `ENEMY_PACE_SIGHT` 20 m with a clear line from the spot. At most one new enemy per `ENEMY_PACE_GAP_SECONDS` 1 s, the one by the friend with the fewest enemies within 35 m, then the nearest. At most `ENEMY_PACE_CALM_ALIVE` 3 alive in the first `ENEMY_PACE_CALM_SECONDS` 20 s of a run (a restart counts), then `ENEMY_MAX_ALIVE`. A live enemy over `ENEMY_PACE_REMOVE` 60 m from every friend is taken away and its event may fire again; a knocked-out one never does.
   - An event fires only when some friend's walk from it is at most `ENEMY_SIGHT` 40 m, read from that friend's field (rebuilt for this when the friend has moved `ENEMY_PACE_FIELD_MOVE` 3 m, never a field per event).
   - An enemy that has stood idle for `ENEMY_PACE_IDLE_SECONDS` 6 s takes no calm place, and is taken away (its event re-armed) once no friend sees it.
   - A group of at most `ENEMY_PACE_SMALL_GROUP` 2 on foot: nobody before `ENEMY_PACE_SMALL_FIRST_SECONDS` 12 s, one at a time until `ENEMY_PACE_SMALL_CALM_SECONDS` 30 s.
   - The taxi route's first event is the point nearest the start that the 25 m rule allows, so that an enemy can walk to the start (26 m).
6. The camera (third person) stays inside: it stops at walls and at the slab. The roof is hidden only from above, as now.
7. Rendering is split in zones (`hall`, `passport`, `baggage`, `duty-free`, `lounge`, `bridge+cabin`, `apron`, `outside`): a zone that cannot be seen from the player's zone is not drawn. The table of which sees which is hand-written and tested against the openings.
8. Light: warm lamps and lanterns inside; on desktop at most 4 real lights near the player, on phones only baked or unlit glow.
9. Budgets: download of new models at most 10 MB, only when the arrival loads; draw calls at any point of the three routes at most 350 desktop and 200 phone; phone keeps shelves and furniture but drops small goods.

## Enemy navigation (`shared/src/enemyNav.ts`)

Enemies run straight at a friend today, through walls. That cannot stay indoors.

- `buildEnemyNav(course: BuiltCourse): EnemyNav` makes a walk grid of 0.5 m cells from the course's ground boxes, patches and walls. A column can hold several floors. A floor cell is open when nothing solid is between 0.3 m and 1.6 m over it, widened by the enemy's radius. Neighbours link when their heights differ by at most `PLAYER_STEP_HEIGHT`; diagonals only when both sides are open.
- `nav.field(target: Vec3, maxDistance: number)` gives, for each reached cell, the walking distance and the next cell. `nav.next(field, pos: Vec3): { x, z, y, distance } | null`.
- Only a course with `enemyNav: true` uses it (the arrival; other maps may later). All others behave exactly as now.
- An enemy targets the friend with the shortest walking distance within `ENEMY_SIGHT` (40 m walked). With a clear straight line on the same floor it runs straight; else it follows the field, and turns smoothly. With no way to a friend it stands idle.
- It stabs only with a clear line between the two, never through a wall or a floor.
- Fields: at most one friend's field is rebuilt per tick, each at most every 0.5 s, or when that friend has moved 1 m, but a move under a tenth (`ENEMY_NAV_FIELD_MOVE_SHARE`) of the straight distance to the nearest enemy that needs the field waits.
- Cost: grid build at most 300 ms at course load, a field at most 3 ms, the average enemy step at most 0.5 ms with 8 enemies and 6 friends, measured on this machine without other load.
- Deterministic: the same inputs give the same moves.

## Also as built (task 2)

- The three stairs inside have 16 steps, the top one flush with the slab.
- The crate stacks stand at z 33; the roadblock stays at x 60.
- The check-in desks are at x -18, z -8 and -16.
- Pickups added: ammo-3, ammo-4 and health-1.
- 148 more solid pieces fill the big rooms and serve as cover (from the look, task 3), with new kinds kiosk, planter, ad-pillar, rug-display, exchange-counter, hire-counter, info-board, partition, pastry-case, column, lost-desk, case-pile, charge-bar and belt-loader. No two pieces, and no piece and wall, stand 0.5 to 0.9 m apart; the plane's seat rows are the one exception.

## Tests

1. Nav: two rooms with a door (goes through the door), a wall with no door (idle), two floors with stairs (goes up; not to the friend straight above), a 0.7 m gap (not used), a step of 0.25 m (used), a patch slope (used), determinism, cost, no stab through a wall, unchanged behaviour on a course without the flag.
2. Layout: all three routes walk from start to `won` with real physics; every room is reachable from the start on the nav grid; no dead-end room (each has two openings); aisles and lanes have the widths above; headroom at least 2 m on every open cell; nobody falls through the slab, the bridge or the cabin; enemy events at least 25 m walked from the start and split over the routes.
3. Client: every solid box inside has a model or a face over it; nothing floats; goods lie on shelves; zones table; budgets; `dressMap` stays out; camera stays inside.
4. Existing arrival tests that name the old back wall, hall size, start or service road change; each is named in the report.

## Tasks

1. [x] Enemy navigation in `shared` (tests 1). Independent: starts now.
2. [x] The layout in `shared` (tests 2). Needs task 1's grid for its reachability tests.
3. [x] The look (tests 3), with the round 4 set B models and screenshots along each route.
4. [ ] Short review, ROADMAP, full checks, merge.
