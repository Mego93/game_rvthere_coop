# Step 40b: the mountain road climbs through its bends

Spec: `docs/superpowers/specs/2026-11-18-stages-and-round3-design.md` (stage 3, "really climbs") and the ROADMAP line for 40b.

Today a bend has to be flat, so the Ourika stage climbs about 57 m. Bends make 2.4 km of its 3.5 km. The goal is a total climb of 150 to 230 m that a Lodgy drives without help outside the steep straights.

## Why bends are flat today

Two pieces of a sloped bend share a height at the centre line only. At a distance `x` from it their surfaces differ by `2 · x · tan(turn / 2) · tan(slope)`: 17 cm at the road's edge (5 m) for a turn of 10° at 11°. The 0.6 m overlap that closes the outer wedge adds a lip of `0.6 · sin(slope)`.

## Task 1: sloped bends (`segments.ts`, `courses/build.ts`, `constants.ts`)

- `ROAD_JOINT_LIP = 0.04` m: the largest step between two pieces, anywhere on the road's width.
- `CURVE_MAX_SLOPE = 9` degrees: below `MOUNTAIN_ANCHOR_SLOPE`, so no bend needs the winch.

Rules:
1. A road may have both `curve` and `slope`, up to `CURVE_MAX_SLOPE`; more throws.
2. A curve whose `slope` is defined, 0 included, is a **fine curve**. Its pieces turn little enough, and overlap little enough (just what closes the wedge at the road's edge), for the step at a joint to stay within `ROAD_JOINT_LIP`, at the segment's two ends too, whatever slope up to `MOUNTAIN_MAX_SLOPE` the neighbour has.
3. A curve without a `slope` is built exactly as today. Every course except `mountain` must come out identical: record the built ground of each course (a hash) before the change and compare.
4. `buildCourse` allows a sloped road next to a curve only when the curve is fine.
5. On the inside of a sloped bend a shoulder never reaches past the bend's centre and never lies on the road or on another stretch's road. Shoulders may be stepped, but no step on them within 3 m of the road is over 15 cm.
6. No solid of one stretch hangs over another stretch's road with less than 6 m of room, and none cuts through it. Where two legs of a hairpin come close at different heights, the shoulder is cut back and the drop between them is closed by a bank, so nobody falls through the world.
7. Stops, checkpoint spawns, pickups, coins, hazards and decor on a sloped bend stand on the surface. Stops still need a flat straight.
8. `reverse.ts` turns a sloped bend into the opposite bend with the opposite slope.

## Task 2: the Ourika plan (`courses/ourika.plan.ts`, regenerated file)

1. Every road segment, bends too, takes its slope from the real heights over its own span × `MOUNTAIN_CLIMB_SCALE`, clamped to `MOUNTAIN_MAX_SLOPE` on straights and `CURVE_MAX_SLOPE` on bends, rounded to 0.1°. The start and end roads stay flat, and so do fuel sites. All its bends are fine curves.
2. `MOUNTAIN_FLAT_LINK` straights are no longer needed; remove them and the constant.
3. A change of slope between two neighbours stays within 14°.
4. Total climb 150 to 230 m. If the scale of 3 gives something else, change `MOUNTAIN_CLIMB_SCALE` only, and say so.
5. The stage keeps its length limits, fuel gaps, three start pickups, boulders on straights of 10° or more, and a course clear of traps.
6. `targetTime` follows the measured scripted lap with the same margin over it as today.

## Task 3: the picture

1. Road, markings, shoulders, relief and banks are drawn without gaps or floating edges in sloped bends (`terrain.ts`, `corridorMesh.ts`, `dressMap.ts`, `decorScatter.ts` read slopes; check each). Shading across the small pieces is smooth.
2. Decor stands on the ground, not on or over the road. The compass, minimap, backdrop and rain still work.
3. Draw calls within 10 % of the stage's present figures on desktop and phone.
4. Pictures from the game with the camera on the scene: a sloped hairpin from the driver's seat, the same from above, a climb with the valley behind, the kasbah end, in clear weather and rain; desktop, one on phone.

## Tests

1. Fine curve: for turns of ±0.3, ±1.5 and ±3.9 rad and slopes of ±3, ±9 and 0, sample the ground on a 0.25 m grid over the road's width: no hole, no step over 4 cm.
2. The same at the joints with neighbours of slope 0, ±9 and ±14.
3. Rule 3's hashes.
4. Rules 5 and 6 over the whole `mountain` course, sampled every metre of road and 0.5 m across.
5. `reverse(reverse(x))` equals `x` with sloped bends.
6. Ourika: climb 150 to 230 m; rules of task 2. Replaces the tests "has no curve next to a slope", "puts a flat link" and "climbs 40 to 260 m" in `ourika.test.ts`, and "curve and slope together throw" in `segments.test.ts`.
7. Drive: the Lodgy drives every bend and every straight under 10° without help (`ourika.drive.test.ts`), and a wheel's vertical jolt in a sloped bend is no greater than on a flat 60 m road with one bump. The RV climbs the bends of 9° too; if it cannot, report the slope it can.
8. A player walking off any edge of a sloped bend lands on solid ground.
9. Building the course takes no more than twice today's time, and a simulation tick with six players on it stays within 15 % of today's; measure both.

Look and feel are for the owner to judge.
