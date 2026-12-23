# Step 43c: the race maps, dressed and de-blocked

Design: `docs/superpowers/specs/2026-11-23-world-art-pass-design.md`. Courses: the five stages, the Full route (`marrakech`), `airport`, `segment-demo`, and Agafay's buggy race, which shares the desert art.

The owner's words: "very detailed with sketchfab models, uneven map", "search the most props to not have any blocky assets", "even the lodgy gamemode". Physics, routes, corridor heights, colliders and target times do not change in this step: it is art only.

## Task 1: models

Every Kenney model that a race map draws is replaced (`car-kit`, `city-commercial`, `city-roads`, `city-suburban`, `nature` in `modelManifest.ts`), and so is every visible box, cylinder or cone that stands for a real object in `propMesh.ts`, `agafayScene.ts` and `winchMesh.ts`.

Sources: Sketchfab, Poly Haven, Quaternius (non-blocky ones only); CC0 or CC BY; the most downloaded usable one, else the most reliable. No rips from games, no real brands or logos, credits in all three places.

| Group | Wanted | Triangles, near / far |
|---|---|---|
| Palms | 3 date palms, 1 young palm, 1 dead | 1,500 / 200 |
| Trees | olive, argan or acacia, poplar (Ourika), pine or cedar, 2 each at most | 1,500 / 200 |
| Desert plants | prickly pear, tall cactus, agave, 3 dry shrubs | 500 / 60 |
| Grass and flowers | 3 tufts as alpha cards, reeds, poppies | 60 / none |
| Rocks | 4 boulders, 2 rock groups, 2 stone scatters | 600 / 80 |
| Cliffs and hills | 3 rock faces that tile side by side | 1,500 / 300 |
| Fields | wheat, maize or alfalfa as rows of cards | 100 / none |
| Buildings | 6 Marrakech houses (ochre, flat roofs), 3 shops with awnings, 2 modern blocks, 3 mountain houses, 1 ruined wall set | 2,000 / 200 |
| Street | lamp, double lamp, electricity pole with wires, 3 road signs (own art), low wall, iron fence, bins | 500 / 60 |
| Road works | barrier, cone, warning light, fence, gravel pile, digger | 800 / 100 |
| Stops | petrol station canopy with pumps, repair garage, food stall with parasol (invented brands) | 3,000 / 400 |
| Roadside life | parked cars (3), moped, donkey cart, market crates, hay bales, well | 2,000 / 200 |
| Vehicles | an RV with six visible seats' worth of windows, and the Lodgy checked in every quality mode | 12,000 / 4,000 on phones |

Budgets: one file at most 350 KB (vehicles 700 KB); the whole race set at most 9 MB on desktop and 5 MB on phones; textures 512 px or smaller, 256 px on phones. A `far` version is made from the same model for everything over 200 triangles.

## Task 2: drawing it

1. A course loads only the models its theme uses. The general download budget test keeps its limit; each theme gets its own check.
2. Same-model items are instanced per tile, as now. Beyond 60 m (phones 35 m) the far version is drawn, with a dither or fade so that nothing pops hard.
3. Draw calls and triangles per frame stay at or below today's figures plus 15 % on each course, measured first (Task 0) at five points of each route; phones: no increase in draw calls.
4. Plants sway slightly in the wind in the shader, on desktop only; "Vehicle sway" does not affect it.
5. Colour: every plant and rock set is tinted to its course's ground, so models from different authors look like one place.
6. Nothing taller than `NEAR_MAX_SIZE` stands on the drivable strip. Clearances, water, mud and wall margins in `decorScatter.ts` stay as they are.
7. Every solid obstacle keeps its collider; the new model covers it within 10 cm.

## Task 3: dressing

1. Each stage has its own look: desert (dunes, acacias, camps, bones, tyre stacks), valley (poplars, reeds, stone walls, terraces, cafés by the water), mountain (adobe villages, scree, junipers), city (ramparts, ochre houses, shops, mopeds, palms in rows), airport road (modern blocks, billboards with our own art, taxis).
2. Three to five landmarks per stage at fixed places, visible from the road.
3. No stretch longer than 60 m without something of interest within 40 m of the road, except open desert, where it is 150 m.
4. Groups, not single scattered objects: a tree with shrubs and stones at its foot, a house with a wall, a cart and a tree.
5. Verges: gravel edge, tyre marks, cracks, patches and faded lines on the road, as merged decals, following `arrivalFacesMesh` practice.

## Task 0: baseline, before anything changes

On each course at five route points, desktop and phone profile: draw calls, triangles, load time, download size. Written to a table at the end of this plan. Step 44 must not be slower than it.

## Tests

1. No race course uses a model from the five Kenney folders (scan the placements of every course).
2. Each theme's download size is within its budget, desktop and phone.
3. Every file in the manifest has its credit in all three places.
4. Placement stays deterministic and respects clearances (existing scatter tests keep passing).
5. Rule 3 of Task 3 holds on every course.
6. Far versions exist for every model over 200 triangles, and the switch follows the distance.
7. Solid obstacles: the model's box matches the collider within 10 cm.
8. The existing scatter tests that name Kenney keys (`decorScatter*.test.ts`, `propMesh.test.ts`, `modelManifest.test.ts`) are updated to the new keys, not loosened.

Rendering is for the owner to judge. The step ends at `needs sign-off`.
