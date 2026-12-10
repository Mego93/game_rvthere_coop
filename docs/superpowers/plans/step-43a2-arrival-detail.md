# Step 43a2: the arrival detail pass

Spec: `docs/superpowers/specs/2026-11-23-world-art-pass-design.md`.

The owner looked at the merged 43a arrival and found it still plain. They accepted this list (2026-12-10):

1. ground detail
2. building faces
3. the sky and the distant backdrop
4. tighter prop groups that tell a story
5. better lighting

Moving people, traffic and birds come with the characters in 43b. The method here is meant to be reused on every map after.

Process: one short Sonnet review, then push, PR and merge. The step ends at `needs sign-off`.

## Constraints

- Shared physics is unchanged. This is client-only art, except where a rule below says otherwise. The arrival tests and routes stay green.
- Budgets:
  - extra download for this pass: at most 4 MB (textures included);
  - phone: the prop cap stays 600, and decals and markings are merged into a few draw calls.
- Asset sources:
  - Textures are CC0 (Poly Haven or ambientCG, as the existing textures in `public/textures` are), credited in CREDITS.md.
  - Models come from Sketchfab: the most downloaded usable one (CC0 or CC BY), or the most reliable usable one if the top hit fails. Every model is credited, and logos are neutralised.

## Rules

### D1. Ground

- **Surfaces.** Each surface gets a texture:
  - the forecourt and plazas: paving tiles, with a large-format pattern near the terminal;
  - the taxi lane and service road: asphalt;
  - the deck: concrete.
- **Kerbs.** 15 cm kerbs (visual only, under the step height) edge every plaza and lane.
- **Painted markings.** Drawn as decals on the ground:
  - lane lines, zebra crossings at the three exits, parking bays on the deck and at the rental stop, arrows, and "TAXI" text at the rank;
  - stains, tyre marks, cracks and drains, scattered by seed.
- **Planted beds.** Grass and flower beds in the planters, along the palm avenue and at the terminal front.

### D2. Building faces

The terminal gets:

- glass panels with mullions;
- pillars between the panels;
- an entrance canopy over each of the three exits;
- a large lit sign above the centre exit, "Aéroport Marrakech Menara", with the Arabic "مطار مراكش المنارة". The sign is drawn in code; no logo.
- flags in a row;
- posters and wayfinding signs on the walls.

The other buildings get the same treatment:

- the car park: a deck edge with railings, lamp posts and a level sign;
- the rental office: a "Car Rental" sign, an awning and a queue barrier.

### D3. Sky and backdrop

- The arrival always uses a clear, sunny sky (an existing HDR) with a warm haze, unless the story weather says otherwise.
- A distant backdrop ring sits outside the walls:
  - the Atlas mountains with snowy tops, as a low-poly mountain range model or a code-built silhouette;
  - Marrakech city silhouettes with the Koutoubia minaret;
  - palm groves.
- None of the backdrop has colliders.

### D4. Prop groups

Hand-composed groups, placed from a small list in `arrivalLayout.ts`:

- a taxi queue: 3–4 taxis nose to tail, plus a taxi sign;
- luggage piles at each exit: trolleys stacked with suitcases;
- a café terrace by the left exit: tables, chairs and parasols;
- lamp posts every 12 m along every path;
- benches in pairs;
- hedges and low walls separating the forecourt, the taxi lane and the car park, as visual dressing that follows existing wall boxes (no new colliders in the open);
- a security booth at the service road roadblock.

`dressMap` keeps the scattered clutter, but its clutter density near the terminal doubles. The phone cap still applies.

### D5. Lighting

- Contact shadows or ambient occlusion under props and buildings. Choose the cheapest approach that works on phones: baked blob shadows on phones, the existing shadow map on desktop.
- Warm hemisphere light and slightly stronger sun.
- Desktop only:
  - lit signs and lamp glow at dusk and night;
  - the time-of-day setting.

## Tests

1. **Pure decal and markings layout.** Every marking lies on walkable ground and never on a wall box. The zebra crossings are at the three exits. The parking bays count at least 16 on the deck.
2. **Prop groups.** Each group's footprint clears the walk lines by 1.5 m, and clears spots, the finish and the vehicle spawn.
3. **Budget.** The new files total at most 4 MB. On phones, the draw calls added by markings are at most 6.
4. **Sign text.** The sign view holds both strings exactly.
5. **Changed tests:** manifest, credits and sketchfab tests, and `arrivalLayout` and `arrivalScene` where needed.

## Tasks

1. **Assets, parallel with task 2.** Into `scratchpad/step43a2-assets/`:
   - CC0 textures: paving tiles (two patterns), concrete, kerb stone, grass;
   - Sketchfab models:
     - a café table set with a parasol;
     - a hedge segment;
     - a low wall segment;
     - a mountain range or backdrop;
     - a minaret or city silhouette;
     - a security booth;
     - extra taxis or suitcases if the existing ones repeat badly;
     - decal-like props: a drain grate and a manhole.
   - Contact sheet.
2. **Client part A, parallel with task 1.** D1 markings, kerbs and decals using the existing textures, D2 faces, D5 lighting, and D3 sky selection, with tests 1 and 4.
3. [x] **Client part B, after 1 and 2.** The new textures and models, D3 backdrop, D4 groups, and tests 2, 3 and 5. Screenshots taken in the real game (not a scratch page), with the sky visible: the terminal front, the forecourt, the taxi lane, the car park, the café, and the phone.
4. **Main session.** ROADMAP decision line, one short Sonnet review, then push, PR and merge.
