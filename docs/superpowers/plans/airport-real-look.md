# The airport, closer to the real one

Asked by the owner on 2026-12-25: the airport looks too much like a riad; take inspiration from the real one (Marrakech Menara). Both places that share its look change: Sunday's terminal (`client/src/render/terminal/`) and Saturday's trolley run (`client/src/render/trolley/`). **Only the look changes:** no layout, rule, collision, route, obstacle or name. Nothing in `packages/shared` changes.

## What the real one is like

From published descriptions: a front of 24 large white diamonds and 3 triangles in concrete, fine arabesque drawings on the glass between them, white panels inside, light that falls through the lattice and moves its shadows over the hall during the day, a wide canopy over the front. The floor is our choice: pale polished stone. No logo, no operator's name; it is inspired by it, not a copy.

## The look

| Now | Then |
|---|---|
| terracotta, ochre and carved plaster walls | white panels with thin joints, a warm white upstairs; one terracotta accent at most per room |
| zellige dado, bands, pilaster feet | a pale stone plinth; zellige only in small places: the café counter, one band at the passport hall |
| pointed arches, brass, cedar beams | diamond lattice in white over glass, slim white round columns, white coffers shaped as diamonds with daylight in them |
| red carpets, rugs on walls, the big rosette | pale stone with a large, quiet diamond inlay; a grey-blue carpet in the lounge; big photographs or plants on the walls |
| brass lanterns | flat round lights and light lines; one group of lanterns in the café and one in the lounge stay, as an accent |
| the building's ochre outside | the white diamond front with its triangles, patterned glass, and the canopy |

- **Lattice:** diamonds about 3.2 m wide and as high as the glass allows, frames 0.25 to 0.35 m, slightly raised with bevelled edges. Drawn once as a shared shape in `terminalLattice.ts`, used by the terminal's front, the lounge's glass wall and the trolley run's windows. The openings stay clear: no bar over an exit or a door.
- **Shadow pattern:** the lattice's light lies on the floors and lower walls as soft bright diamonds, slanted: a texture on a decal, no real shadow, one draw call a zone.
- **Glass:** a faint white eight-point star pattern, near the edges of each diamond.
- **Light:** the baked light becomes neutral and brighter, a touch warm in the sun patches. White must not burn out: walls stay under full white so that figures, signs and shadows read.
- Signs keep their words and three languages, on dark blue-grey. Shops may keep their own colours: they are the colour of the place.

## Order

1. The shared surfaces, colours, lattice and light, then Sunday's terminal, inside and front.
2. The trolley run.
3. New pictures of the trolley run in `docs/pictures`, before and after.

## Checks

- Every existing test passes unchanged, but for one that names a look (say which). Same draw call and triangle limits: phones 200 (Sunday) and 110 with 450,000 triangles (trolley); no more than 5 draw calls over today's.
- New tests: the lattice covers a wall of glass and leaves every opening clear; it stays within the wall's thickness, so that nobody walks into it; no real name on a sign.
- Looked at from the same places before and after: passport hall, main hall, café, lounge, forecourt; lounge, duty-free, belts, walkways and jet bridge of the trolley run; on a phone's size too.
