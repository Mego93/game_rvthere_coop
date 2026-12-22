# Step 43b: non-blocky characters with real animations

Design: [world art pass](../specs/2026-11-23-world-art-pass-design.md), section "Characters". Client and assets only: no change in `shared`, `server` or the protocol. Ends at `needs sign-off`.

## Sources

- **Animations:** Quaternius, Universal Animation Library 1 and 2 (Standard), CC0, uploaded by the author on OpenGameArt (`universal-animation-library`, `universal-animation-library-2`). Library 1 has bones named `DEF-*`, library 2 the Unreal names (`pelvis`, `spine_01`, `Head`, `hand_r`...). The build script maps both to the Unreal names.
- **Bodies:** human models with clothes, CC0 or CC BY, from Sketchfab or Quaternius's packs on OpenGameArt. Task 1 picks them. The bare mannequin of the libraries is the skeleton's reference, not a finished character: it has no face and no clothes.
- **Fallback rule (from the design):** if no body reaches the bar below, task 1 stops and reports what is missing. The blocky figures stay until the replacement is complete.

## Assets (task 1)

Output in `packages/client/public/models/characters/`:

- `human.glb`: one skeleton (Unreal bone names, front on +Z, feet at the origin, metres, 1.8 m tall), all parts skinned to it as separate named meshes:
  - `body` (head with a modelled face and ears, neck, hands), material `skin`; eyes and brows in material `face`;
  - one mesh per outfit, named `outfit-halfzip`, `outfit-jacket`, `outfit-sweater`, `outfit-cardigan`, `outfit-hoodie`, `outfit-tee`, `outfit-sweatshirt`, `outfit-suit`; materials `top`, `under`, `trim`. Outfits may share a base garment with added parts (hood, collar, zip, open front);
  - `trousers`, `shoes`;
  - `hair-short`, `hair-wavy`, `hair-swept`, `hair-long`, `beard`, `moustache`; material `hair`;
  - `glasses-round`, `hat-cap`, `hat-fez`, `hat-beanie`, `bandana`;
  - `robe` and `turban`, `hood` for Souleyman and the sellers of step 41d.
- `human-clips.glb`: the skeleton and only the clips listed below, keys resampled to at most 30 per second, no root translation (in place).
- Six fixed faces: one per friend, as small differences (brow, eye and nose shape by morph target or by texture). Faces are invented; no photo of a real person is used.
- Budgets: the two files together at most 3 MB; a dressed friend at most 8,000 triangles; at most 6 draw calls per dressed friend after merging parts that share a material.
- Clip names in the file: `idle`, `walk`, `jog`, `sprint`, `jumpStart`, `jumpLoop`, `jumpLand`, `crouchIdle`, `crouchWalk`, `slide`, `sit`, `drive`, `carry` (walking) and `carryIdle`, `aim`, `shoot`, `melee`, `knockback`, `lie`, `getUp`, `death`, `kneelFix` (revive, repair), `consume`, `dance`, `golfSwing`.
  - `carryIdle`, `lie` and `golfSwing` have no direct source: `carryIdle` is a held frame of the carry clip, `lie` the last frame of `death`, `golfSwing` is keyed in the build script from the spine and arm bones (address, backswing, strike, follow-through, 1.2 s).
- The scripts that build the files are committed in `scripts/assets/` (`buildCharacters.*`), so the build can be repeated. Credits go in the root `CREDITS.md`, `packages/client/public/CREDITS.md` and `models/characters/License.txt`.

## Client

New files in `packages/client/src/render/`:

- `humanRig.ts`
  - `HUMAN_BONES`: the bones the code uses: `hips`, `spine`, `neck`, `head`, `handRight`, `handLeft`, `upperArmLeft`, `upperArmRight`, `lowerArmLeft`, `lowerArmRight`, mapped to the file's names.
  - `interface HumanLook { skin: string; top: string; under?: string; trim?: string; trousers: string; shoes: string; hair: { style: HairStyle; colour: string }; facial: FacialStyle; outfit: OutfitKey; glasses: 'none' | 'round'; hat: 'none' | 'cap' | 'fez' | 'beanie' | 'turban' | 'hood'; bandana?: string; robe?: string; face: number }`
  - `lookFor(appearance: Appearance): HumanLook` (pure), `createHuman(look: HumanLook): Human | null` (null when a file did not load), `disposeHuman(human: Human): void`.
  - `interface Human { root: THREE.Group; bones: Record<HumanBone, THREE.Bone>; mixer: THREE.AnimationMixer; actions: Map<ClipName, THREE.AnimationAction> }`
- `humanMotion.ts` (pure, no Three.js)
  - `interface MotionInput { speed: number; grounded: boolean; vy: number; stance: 'stand' | 'crouch' | 'slide'; seated: 'none' | 'sit' | 'drive'; carrying: boolean; aiming: boolean; downed: boolean; holding: 'none' | 'fix' | 'consume'; golf: boolean }`
  - `motionFor(input: MotionInput): { base: ClipName; upper: ClipName | null; rate: number }`
  - `enemyMotion(state: EnemyState, t: number): { base: ClipName; once: boolean; rate: number; duration?: number; phase?: number }`: `t` is the seconds since the state began, `duration` fits a clip into a window, `phase` (0..1) places the melee clip on the stab cooldown.
- `humanAnimator.ts`: `createAnimator(human)` with `update(motion, seconds, now?)`, `playOnce(clip)`, `emote(emote | null, now)`. The animator waits out rule 2's 0.12 s airborne and plays `death` on entering `lie`.

Changed: `playerMesh.ts`, `enemyMeshes.ts`, `souleyman.ts`, `villaScene.ts`, `handItem.ts`, `models.ts`, `modelManifest.ts`, `game.ts`, `ui/characterPicker.ts`, `ui/lobby.ts`.
Removed once nothing uses them: `characterRig.ts`, `seatedPose.ts`, `enemyPose.ts`, `character-c.glb` and its texture. `colourMaterial`, `cached` and `merged` move to `sharedMeshes.ts` if other files still need them.

### Rules

1. The exported functions of `playerMesh.ts` keep their names and signatures. The drawn height stays `PLAYER_HEIGHT`, the feet stay at the origin and the figure faces -Z.
2. Base clip, first match wins: downed `lie` (entered through `death`), seated `drive` or `sit`, golf turn `golfSwing` held at its first frame, slide `slide`, airborne for more than 0.12 s `jumpLoop`, crouch `crouchIdle` or `crouchWalk`, carrying `carryIdle` or `carry`, holding `kneelFix`, then by speed: under 0.3 m/s `idle`, under 2.6 `walk`, under 5.5 `jog`, else `sprint`.
3. Upper clip (spine and up, over the base): aiming `aim`, consuming `consume`, carrying while crouched (or at a gait above 1.3 m/s, rule 4) `carryIdle`, else none. It never applies while downed, seated or in golf.
4. A moving clip's rate is the drawn speed divided by the clip's stride speed times `HUMAN_SCALE`, clamped to 0.4-2.4. Measured strides at 1.8 m (m/s): walk 1.09, jog 6.02, sprint 9.18, crouchWalk 0.74, carry 0.69. Walk gives way to jog at 2.0 m/s (not 2.6), so the game's 4.5 m/s runs the jog near its natural pace and 7 m/s the sprint. Carrying above 1.3 m/s is the base `walk`, `jog` or `sprint` with `carryIdle` on the upper body; at or below it, `carry`. A crouch at 2.2 m/s skates a little: accepted.
5. Clips cross-fade in 0.15 s. The mesh is no longer squashed for a crouch or tipped for a slide or a downed player: the clips do that. The name tag follows the head bone. The idle clip stands hunched, looking down: the animator adds a small offset to the upper spine, neck and head (neck and head only with the gun up) so that a standing figure looks level; it fades with the idle clip.
6. A `shot` event plays `shoot` once on that player; `golfSwing` plays once on a stroke; a revive or respawn plays `getUp` once (not on a hidden figure); it fades out when the player moves faster than 0.5 m/s.
7. Emotes: `dance` uses its clip. `sixSeven`, `dab` and `wave` keep `emotePose` timings and are applied on the arm, spine and head bones over the base. `EMOTE_SECONDS`, the ramp and the cancel rules do not change.
8. Enemies: idle `idle`, run `jog` at its natural pace for 5.5 m/s (the clip leans forward; the knife stays in the right hand), attack `melee` (its strike at the server's stab time), slip `knockback` then `lie` then `getUp`, down `knockback` then `lie`, dead `death` and stay down. Same clothes as now: brown jacket, dark trousers, black beanie, red bandana.
9. Held items attach to `handRight`; the gun points forward while aiming, the knife along the fist, the driver down to the ground at address.
10. Friends keep the colours of `CHARACTER_LOOKS` and their hair, facial hair, glasses and outfit. Skin, glasses, top and hat stay choices. Eyes and smile leave the picker and the portrait; the client always sends `default` for both, and the wire format is unchanged.
11. Souleyman's four looks, the absent friends on the couch, buggy riders and the phone's figures all use the same human.
12. Phones: no shadow casting from hair, glasses or face parts; animation mixers of figures more than 40 m away update every third frame. Desktop: every frame.
13. If a character file does not load, the capsule fallback of `playerMesh.ts` and the box fallback of `enemyMeshes.ts` still work.

### Settled after task 1

- Measured strikes: `melee` 0.30 s of 1.0 s, `shoot` 0 s, `golfSwing` 0.70 s of 1.2 s. `kneelFix` starts standing: play its kneeling part in a loop while the hold lasts.
- The figure's meshes are merged per person, with the material colours baked into the vertex colours (times the existing values), so a dressed friend needs at most 6 draw calls. The face morphs `face0`-`face5` (sounile, rafael, nandan, alexander, luiz, huu) and the hair's `hat` morph (1 under a cap, fez or beanie) are baked into the merged geometry. Geometry is cached per look and shared by figures with the same look.
- Brows are a `body` primitive with the `hair` material.
- The robe replaces both outfit and trousers.
- **Own skin tones (owner, 2026-12-22):** `CHARACTER_LOOKS` gains `skin`, the colour the `default` choice gives: Sounile and Huu `#d9a877`, Nandan `#a56b43`, the others `#f6d1a5`. The picker's portrait and swatch show it too.
- Huu's hair is jaw length (owner, 2026-12-22); the key stays `long`.

## Tests

1. `humanMotion.test.ts`: every branch of rule 2 in order, rule 3, the rate clamp, and each `EnemyState`.
2. `humanRig.test.ts`: `lookFor` for the six friends and every choice; with the real files, each friend shows exactly their own parts, in the right colours, within 8,000 triangles and 6 draw calls.
3. `humanAssets.test.ts`: every bone, mesh and clip named above exists; no clip moves the root by more than 5 cm; the files are within 3 MB; credits exist in all three places.
4. `humanAnimator.test.ts`: cross-fade weights sum to 1; upper clips leave the legs alone; `playOnce` returns to the base; emotes ramp and restore.
5. `playerMesh.test.ts`, `enemyMeshes.test.ts`, `villaScene.test.ts`, `souleyman` tests: height, facing, feet at the origin, gun and driver visibility, downed, disposal of cloned skeletons and materials, two figures animate independently.
6. `characterPicker.test.ts`, `lobby` tests: no eyes or smile rows; `default` is sent.

Existing tests that change: `characterRig.test.ts`, `enemyPose.test.ts` and `seatedPose.test.ts` are replaced by the tests above; `playerMesh.test.ts`, `enemyMeshes.test.ts`, `characterPicker.test.ts`, `emotePose.test.ts` (node names), `modelManifest.test.ts` (character files), and the villa, buggy and Souleyman tests where they look up the old node names.

## Tasks

1. [x] Assets: pick bodies, build `human.glb` and `human-clips.glb`, test 3, a contact sheet of the six friends and of the main poses.
2. [x] `humanMotion`, `humanRig`, `humanAnimator` (tests 1, 2, 4).
3. [x] Friends, enemies, Souleyman, villa and buggy moved to the human; held items, emotes, golf; old rig removed (test 5).
4. [x] Picker and portrait without eyes and smile (test 6).
5. [ ] Short review, screenshots from the real game, ROADMAP, full checks, merge.
