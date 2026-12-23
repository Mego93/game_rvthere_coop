# Step 43d: the villa, the camp and PrimeGolf, dressed and de-blocked

Design: `docs/superpowers/specs/2026-11-23-world-art-pass-design.md` (landmarks and buildings, uneven ground), the villa's description in `2026-11-18-story-mode-design.md`, the hub in `2026-11-21-story-mode-framework-design.md`. The villa is drawn from those words only; the owner's photos are never used, copied or described further.

The owner's words: "very detailed with sketchfab models, uneven map, same for all next maps", "not have any blocky assets". What each spot, goal, minigame and price does stays unchanged.

## Shared rules

1. Every spot keeps its id, kind, position in x and z, and radius. A spot's y follows the ground under it.
2. Every solid piece of furniture or planting that a player can walk into has a box in the shared course, listed in one place per map with its model key; the model covers its box within 10 cm. Soft plants have none.
3. The walk tests stay: from the spawn a player reaches every spot. New: every door keeps 1.2 m of free width, and no box stands within a spot's standing place (0.5 m round its centre).
4. Uneven ground uses heightfield patches (`makePatch`, as in `arrival.ts`); slopes at most 25 degrees, steps at most `PLAYER_STEP_HEIGHT`. Vehicles parked on the map stand on flat ground.
5. Each map loads only its own models. Budgets per map: villa 8 MB desktop, 4 MB phones; camp and PrimeGolf 4 MB and 2 MB. Texture size at most 512 px, 256 px on phones.
6. Draw calls at five fixed views per map (Task 0): at most 250 on desktop, 150 on phones, and never more than 15 % above the baseline on phones.
7. Every visible box that stands for a real object is replaced: house walls and roof, tent, golf bay, fences, tee mat, screens. The physics boxes stay, invisible.
8. Reuse the models already in the repository first. New ones: CC0 or CC BY, no logos, credited in all three places.

## Task 0: baseline

Draw calls, triangles, load time and download at five views per map, desktop and phone; table at the end of this plan.

## Task 1: the villa

1. **House:** sand-beige render with a plinth, a parapet round the flat roof, solar panels, black-framed sliding glass doors with real frames and reflections, one or two of them half open, a pergola over part of the terrace, outdoor wall lights. The three rooms keep their walls and doors.
2. **Kitchen:** fitted units with fridge, oven, sink, hood and shelves along the free walls, the black island with bar stools, pans, fruit and bread.
3. **Living and dining:** rug, coffee table with laptops, cups and game pads, television unit, grey curtains, the crystal chandelier over the long black table with its velvet chairs, plants, paintings of our own.
4. **Wing:** the six beds as real beds with bedding, bedside tables and lamps, wardrobes, open suitcases; the desk row with office chairs, screens and cables.
5. **Pool and terrace:** stone paving with joints, coping, underwater lights, clear water with moving light, blue-and-white loungers with towels, fringed parasols, an outdoor shower, a dining corner and a barbecue.
6. **Garden:** gentle mounds up to 1.2 m outside the paths, stone paths to the court, the gym and the gate, olive and palm groups, lavender, bougainvillea on the outer wall, hedges, terracotta pots, garden lights that shine at night.
7. **Court:** blue and green pickleball court with net, fence posts, a bench, paddles and balls. **Gym:** glass front with a lit edge, treadmills, weight rack, bench, mats, mirror; the blue-tiled cold plunge beside it.
8. **Gate:** outer wall in render with tiles on top, an iron gate standing open, a name plate of our own, the gravel court where the Lodgy stands, the shop and the ATM as a small street front, the neighbour's roofs, palms and the Atlas beyond the wall.
9. Under a roof the ceiling is drawn from inside, and the third-person camera never sees through or into a wall more than it does today.

## Task 2: the camp

1. A berber tent with sagging fabric, poles, ropes and patterned lining, two smaller tents and an open shade beside it; inside, layered rugs, cushions, low tables, lanterns, tea set, tajines.
2. Ground: stony desert with dunes up to 1.5 m at the clearing's edges, a fire pit with logs, a path of lanterns from the buggy to the door. The fence becomes low stone walls and woven screens.
3. Camels, a well, jars, sacks, firewood, a handcart; beyond the fence, rock hills, acacias, more tents and the Atlas in the haze.

## Task 3: PrimeGolf

1. The ball's ground inside every ring and between them stays exactly as flat as today: the ball's physics and the scores do not change. Mounds and slopes only within 8 m of the field's side edges, outside every ring.
2. The bay: a two-storey driving-range front with bays side by side, dividers, ball dispensers, club racks, a mat, screens, sofas, high tables, a bar with stools, lamps, and the sign "PrimeGolf" in our own design. Only our bay can be entered.
3. The field: mown stripes in two greens, target greens as sunken bowls drawn without changing the ground, rings lit at night, distance boards every 50 m, tall net poles with nets, trees and the town beyond.
4. The Lodgy's parking: painted bays, kerbs, planters.

## Order and hand-over

Task 0, then the villa (picture sheet for the main session before the next task), camp, golf (sheet). Commit after each part. The step ends at `needs sign-off`.

## Tests

1. Spots: ids, kinds, x, z and radii equal today's.
2. Walk tests with the new boxes; free width at doors; no box in a standing place.
3. The pool can still be climbed out of; the Lodgy and the buggy rest on their ground.
4. Golf: ball flights with fixed inputs land where they land today, within 1 mm, on all rings.
5. Each map's download and draw-call budgets.
6. Every solid model covers its box within 10 cm; every file is credited.
7. Existing tests to change: `villaLayout.test.ts`, `villaScene.test.ts`, `campLayout.test.ts`, `golfLayout.test.ts` (new placements), and the ground checks in `villa.test.ts`, `camp.test.ts` and `primegolf.test.ts` (patches as well as boxes). They are updated, not loosened.

Rendering is for the owner to judge.

## Baseline (Task 0)

`node scripts/perf/storyBaseline.mjs` (software GL, midday, clear; desktop 1280x720, phone 844x390). Views in `scripts/perf/storyViews.js`. Downloads include what comes with the page.

| Map | Profile | Draw calls (gate/terrace/living/kitchen/above; arrive/tent/inside/edge/above; park/bay/field/side/above) | Triangles (thousands) | Load (s) | Models (MB) | Textures (MB) |
|---|---|---|---|---|---|---|
| villa | desktop | 446 / 387 / 305 / 185 / 497 | 200 / 166 / 116 / 83 / 215 | 2.8 | 13.18 | 3.90 |
| villa | phone | 245 / 158 / 84 / 39 / 265 | 107 / 69 / 17 / 11 / 110 | 2.1 | 12.54 | 1.96 |
| primegolf | desktop | 88 / 87 / 80 / 68 / 79 | 10 / 10 / 5 / 5 / 5 | 1.8 | 12.96 | 3.90 |
| primegolf | phone | 75 / 73 / 73 / 67 / 74 | 5 / 5 / 5 / 5 / 5 | 1.7 | 12.32 | 1.96 |
| camp | desktop | 229 / 191 / 177 / 228 / 233 | 198 / 165 / 152 / 198 / 201 | 2.2 | 13.73 | 3.90 |
| camp | phone | 126 / 94 / 71 / 126 / 127 | 101 / 67 / 52 / 99 / 102 | 1.9 | 13.09 | 1.96 |
