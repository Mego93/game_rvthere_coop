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
6. Nothing taller than `NEAR_MAX_SIZE` stands on the drivable strip, except the soft plants of Task 3 rule 6. Clearances, water, mud and wall margins in `decorScatter.ts` stay as they are.
7. Every solid obstacle keeps its collider; the new model covers it within 10 cm.

## Task 3: dressing

1. Each stage has its own look: desert (dunes, acacias, camps, bones, tyre stacks), valley (poplars, reeds, stone walls, terraces, cafés by the water), mountain (adobe villages, scree, junipers), city (ramparts, ochre houses, shops, mopeds, palms in rows), airport road (modern blocks, billboards with our own art, taxis).
2. Three to five landmarks per stage at fixed places, visible from the road.
3. No stretch longer than 60 m without something of interest within 40 m of the road, except open desert, where it is 150 m.
4. Groups, not single scattered objects: a tree with shrubs and stones at its foot, a house with a wall, a cart and a tree.
5. Verges: gravel edge, tyre marks, cracks, patches and faded lines on the road, as merged decals, following `arrivalFacesMesh` practice.

Added after the Task 1 pictures (the maps were still plain):

6. The strip beside the road: soft plants a car can plausibly drive through (shrubs, tall grass, reeds, wheat, maize and alfalfa rows, poppies, small agaves) may stand from 9 m off the centre line, up to 1.6 m tall, without a collider. Solid-looking things (trees, rocks, walls, buildings) never stand on the drivable strip without a collider. Rows of palms follow the same rule as the lamps, which have no collider.
7. Ground: two or three materials blended by noise and by distance from the road, soft colour variation over 20 to 80 m, tyre tracks, dry stream beds, stone patches; no visible tiling.
8. Road: worn verges with spilling gravel, patches, faded centre and edge lines, sand drifts (desert), kerbs and pavements (city), tyre marks before bends.
9. River: colour from depth, moving ripples, foam at the banks, wet pebble banks, reeds; no tree in the water. Valley green towards olive and dry grass.
10. A far background per stage: snow on the Atlas in the haze, a line of palms, the city with its minaret.
11. Stop zones and the finish are a ring with a low glow on the ground, not a see-through box.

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

## Baseline (Task 0, taken on 6713537)

Rerun with `CHROMIUM=<path> node scripts/perf/raceBaseline.mjs`. Each row builds the course's scenery, terrain and vehicle as the game does, with the camera 9 m behind the vehicle at 10, 30, 50, 70 and 90 % of the route, at midday in clear weather; desktop 1280x720, phone 844x390. Players, enemies, animals and items are left out. Draw calls and triangles include the shadow pass on desktop. Load times are from software GL on a shared machine: compare them with each other only. Models and textures are what the page fetched (skies are not counted).

| Course | Profile | Draw calls at 10/30/50/70/90 % | Triangles (thousands) at the same points | Load (s) | Models (MB) | Textures (MB) |
|---|---|---|---|---|---|---|
| desert | desktop | 216 / 266 / 266 / 235 / 201 | 261 / 315 / 314 / 271 / 231 | 2.1 | 17.56 | 3.90 |
| desert | phone | 162 / 190 / 172 / 162 / 137 | 163 / 213 / 177 / 137 / 136 | 1.9 | 17.29 | 1.96 |
| valley | desktop | 259 / 258 / 257 / 192 / 186 | 2004 / 2944 / 2662 / 2553 / 2389 | 2.7 | 17.56 | 3.90 |
| valley | phone | 200 / 197 / 194 / 136 / 128 | 1055 / 1439 / 979 / 1046 / 874 | 2.2 | 17.29 | 1.96 |
| mountain | desktop | 244 / 230 / 315 / 290 / 455 | 225 / 258 / 305 / 264 / 269 | 3.2 | 17.56 | 3.90 |
| mountain | phone | 179 / 153 / 249 / 211 / 320 | 143 / 115 / 135 / 148 / 167 | 2.6 | 17.29 | 1.96 |
| city | desktop | 323 / 329 / 252 / 257 / 265 | 356 / 375 / 357 / 353 / 333 | 2.5 | 17.56 | 3.90 |
| city | phone | 234 / 265 / 175 / 181 / 170 | 202 / 214 / 222 / 219 / 171 | 2.1 | 17.29 | 1.96 |
| airport-road | desktop | 274 / 295 / 232 / 227 / 205 | 231 / 271 / 302 / 306 / 237 | 2.4 | 17.56 | 3.90 |
| airport-road | phone | 188 / 195 / 150 / 167 / 146 | 118 / 130 / 200 / 168 / 200 | 1.8 | 17.29 | 1.96 |
| marrakech | desktop | 251 / 272 / 263 / 283 / 271 | 500 / 703 / 706 / 493 / 527 | 3.5 | 17.56 | 3.90 |
| marrakech | phone | 179 / 180 / 184 / 217 / 193 | 326 / 431 / 423 / 364 / 339 | 3.4 | 17.29 | 1.96 |
| airport | desktop | 187 / 224 / 206 / 210 / 190 | 251 / 231 / 159 / 151 / 153 | 1.9 | 17.56 | 3.90 |
| airport | phone | 128 / 160 / 147 / 129 / 107 | 178 / 121 / 101 / 89 / 78 | 1.8 | 17.29 | 1.96 |
| segment-demo | desktop | 192 / 181 / 185 / 184 / 155 | 76 / 67 / 67 / 68 / 64 | 1.8 | 17.56 | 3.90 |
| segment-demo | phone | 137 / 135 / 129 / 114 / 100 | 47 / 47 / 47 / 45 / 36 | 1.8 | 17.29 | 1.96 |
| agafay | desktop | 230 / 248 / 195 / 193 / 220 | 274 / 417 / 346 / 303 / 322 | 2.1 | 17.56 | 3.90 |
| agafay | phone | 185 / 179 / 149 / 144 / 170 | 180 / 163 / 178 / 192 / 183 | 2.2 | 17.29 | 1.96 |

## After Tasks 1 to 3

The same script and points, after the new models, the drawing changes and the dressing. It now also draws the flags, horizons and airport sights.

| Course | Profile | Draw calls at 10/30/50/70/90 % | Triangles (thousands) at the same points | Load (s) | Models (MB) | Textures (MB) |
|---|---|---|---|---|---|---|
| desert | desktop | 222 / 222 / 215 / 238 / 217 | 269 / 248 / 231 / 258 / 237 | 3.5 | 15.89 | 3.90 |
| desert | phone | 137 / 156 / 146 / 140 / 122 | 118 / 122 / 99 / 93 / 88 | 2.7 | 14.33 | 1.96 |
| valley | desktop | 265 / 251 / 251 / 197 / 198 | 284 / 276 / 259 / 257 / 245 | 2.7 | 16.12 | 3.90 |
| valley | phone | 189 / 179 / 176 / 117 / 128 | 109 / 130 / 121 / 92 / 90 | 2.4 | 14.26 | 1.96 |
| mountain | desktop | 193 / 179 / 259 / 232 / 401 | 171 / 198 / 221 / 188 / 251 | 2.7 | 15.72 | 3.90 |
| mountain | phone | 145 / 119 / 209 / 170 / 283 | 102 / 100 / 117 / 107 / 132 | 1.9 | 14.39 | 1.96 |
| city | desktop | 278 / 273 / 210 / 248 / 206 | 302 / 348 / 342 / 335 / 328 | 2.1 | 17.15 | 3.90 |
| city | phone | 204 / 227 / 142 / 171 / 138 | 150 / 161 / 161 / 166 / 147 | 1.9 | 14.75 | 1.96 |
| airport-road | desktop | 265 / 267 / 236 / 219 / 204 | 250 / 255 / 293 / 258 / 240 | 2.5 | 17.03 | 3.90 |
| airport-road | phone | 181 / 186 / 137 / 162 / 137 | 128 / 128 / 107 / 113 / 113 | 1.9 | 14.94 | 1.96 |
| marrakech | desktop | 189 / 227 / 230 / 246 / 206 | 309 / 449 / 441 / 366 / 319 | 3.1 | 16.94 | 3.90 |
| marrakech | phone | 134 / 139 / 149 / 180 / 141 | 198 / 270 / 254 / 238 / 193 | 2.6 | 14.61 | 1.96 |
| airport | desktop | 130 / 165 / 154 / 139 / 130 | 90 / 98 / 89 / 104 / 93 | 1.5 | 15.94 | 3.90 |
| airport | phone | 87 / 120 / 108 / 84 / 74 | 57 / 62 / 54 / 55 / 39 | 1.1 | 13.61 | 1.96 |
| segment-demo | desktop | 147 / 141 / 146 / 150 / 114 | 54 / 52 / 59 / 52 / 46 | 1.4 | 13.61 | 3.90 |
| segment-demo | phone | 105 / 103 / 99 / 82 / 68 | 33 / 32 / 33 / 31 / 25 | 1.1 | 12.65 | 1.96 |
| agafay | desktop | 197 / 223 / 158 / 161 / 155 | 238 / 363 / 280 / 234 / 219 | 2.0 | 15.09 | 3.90 |
| agafay | phone | 156 / 151 / 120 / 114 / 120 | 160 / 130 / 122 / 144 / 131 | 1.7 | 13.99 | 1.96 |
