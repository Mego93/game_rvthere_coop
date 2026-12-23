# Credits

Most of what is here is CC0 1.0 (public domain dedication); no attribution is required, but the sources are recorded. The two vehicle models in `models/real` and the models in `models/sketchfab` are CC BY 4.0 and need the credits below. Sounds are recorded in `sounds/LICENSE.md`.

Route geometry derives from OpenStreetMap data: © OpenStreetMap contributors, available under the Open Database Licence (ODbL). See https://www.openstreetmap.org/copyright .

Mountain stage (Ourika road): Route: OpenStreetMap contributors (ODbL); heights: SRTM via OpenTopoData.

# Fonts

Both fonts are licensed under the SIL Open Font License 1.1 (https://openfontlicense.org), are used unmodified (Latin subset, variable woff2) and are served from the game's own files, from the npm packages `@fontsource-variable/rubik` and `@fontsource-variable/inter`.

- "Rubik" by Hubert & Fischer and Meir Sadan, used for titles and numbers. Source: https://fontsource.org/fonts/rubik (https://fonts.google.com/specimen/Rubik). Licence: SIL Open Font License 1.1.
- "Inter" by Rasmus Andersson, used for text. Source: https://fontsource.org/fonts/inter (https://rsms.me/inter/). Licence: SIL Open Font License 1.1.

## models/real

Both models are licensed CC BY 4.0 (Creative Commons Attribution 4.0 International, http://creativecommons.org/licenses/by/4.0/). Each was modified: simplified geometry and resized textures for real-time use. The licence text and these notes also sit in the folder's `License.txt`.

- "Dacia Lodgy 2012-2022" by Merc_TV. Source: https://sketchfab.com/3d-models/dacia-lodgy-2012-2022-2949cd4dce264bb79b8180248b6754ec . Licence: CC BY 4.0. Used as `lodgy-merc_tv.glb`. Modified: simplified geometry and resized textures for real-time use (interior parts removed, colours assigned (white paint), wheels made separate nodes, maker badge and rear lettering removed).
- "Free Low-poly Vintage Hippy Camper Van" by Libau Media. Source: https://sketchfab.com/3d-models/free-low-poly-vintage-hippy-camper-van-931d18f3e94b4cd580440bdc85436734 . Licence: CC BY 4.0. Used as `camper-libau.glb`. Modified: simplified geometry and resized textures for real-time use (rescaled, turned to face -Z, lengthened between the axles).
- "FREE GMC Motorhome reimagined low poly" by lionsharp. Source: https://sketchfab.com/3d-models/6hiH0iyDqXqtdD9wbqSbyLLhKmz . Licence: CC BY 4.0. Used as `motorhome-gmc.glb` and `motorhome-gmc-phone.glb`. Modified: decimated to 12,000 triangles (4,000 for phones); the maker badge, plate, studio mark and stickers removed; own glass and trim materials.

## models/race

Race-map scenery. `near/` is drawn close by, `far/` past the switch distance and `phone/` in place of `near/` on phones and software GL; a model keeps its file name in all three. Models by others are licensed CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/) and were modified as noted: simplified, textures resized and re-encoded, names and brands removed.

- "Trash Can" by longtail. Source: https://sketchfab.com/3d-models/f61aeec14ff441abb0f6add5485a2e90 . Licence: CC BY 4.0. Used as `bin-wheelie.glb`. Modified: one of the four bins, decimated.
- "Eroded Desert Rock" by bilgehan.korkmaz. Source: https://sketchfab.com/3d-models/b6f6b255971d4b91bb708e406671535a . Licence: CC BY 4.0. Used as `boulder-1.glb`. Modified: decimated, ochre tint; far = closed convex hull.
- "HQ Big Rock" by not_lonely. Source: https://sketchfab.com/3d-models/38090ffb26b345c185c615b51fb1beb6 . Licence: CC BY 4.0. Used as `boulder-2.glb`. Modified: as boulder-1.
- "Rocks Set Stone Collection Scan" by perz_scans. Source: https://sketchfab.com/3d-models/b45a40fd145c4b9ba7bc5351d344db17 . Licence: CC BY 4.0. Used as `boulder-3.glb`. Modified: one rock of the scan set, decimated, ochre tint.
- "Rocks Set Stone Collection Scan" by perz_scans. Source: https://sketchfab.com/3d-models/b45a40fd145c4b9ba7bc5351d344db17 . Licence: CC BY 4.0. Used as `boulder-4.glb`. Modified: as boulder-3.
- "Realistic HD Barbary fig (14/54)" by PlantCatalog. Source: https://sketchfab.com/3d-models/43e979c879b5432096e5aadde5961a6f . Licence: CC BY 4.0. Used as `cactus-pear.glb`. Modified: needles and most fruit dropped, paddles decimated.
- "Cart and horse" by depro777ru. Source: https://sketchfab.com/3d-models/1c130992d2d64b4ba127ba1df6735229 . Licence: CC BY 4.0. Used as `cart-mule.glb`. Modified: floor, barrels, hay, reins removed; horse scaled .82 and recoloured as a mule; decimated; far = two crossed cards rendered from the near model.
- "Desert Cliff 6" by WireframeArt. Source: https://sketchfab.com/3d-models/ed2e9c7e976e4768868481e4a5c63f6f . Licence: CC BY 4.0. Used as `cliff-a.glb`. Modified: own geometry (three pieces share edge profile, 12 m wide, 8 m high, tile side by side); texture cropped, made seamless, strata added.
- "Desert Cliff 6" by WireframeArt. Source: https://sketchfab.com/3d-models/ed2e9c7e976e4768868481e4a5c63f6f . Licence: CC BY 4.0. Used as `cliff-b.glb`. Modified: own geometry (three pieces share edge profile, 12 m wide, 8 m high, tile side by side); texture cropped, made seamless, strata added.
- "Desert Cliff 6" by WireframeArt. Source: https://sketchfab.com/3d-models/ed2e9c7e976e4768868481e4a5c63f6f . Licence: CC BY 4.0. Used as `cliff-c.glb`. Modified: own geometry (three pieces share edge profile, 12 m wide, 8 m high, tile side by side); texture cropped, made seamless, strata added.
- "Maize Corn Plant" by gilles.schaeck. Source: https://sketchfab.com/3d-models/5fd3b104d8104519b061469c365d4974 . Licence: CC BY 4.0. Used as `field-maize.glb`. Modified: rendered into row cards.
- "Wheat" by KillTheSaint. Source: https://sketchfab.com/3d-models/8d2edddda3104aab8108dffa1bbab6b2 . Licence: CC BY 4.0. Used as `field-wheat.glb`. Modified: rendered into row cards.
- "Hay bales" by zbrojmistrz. Source: https://sketchfab.com/3d-models/d6e087f9a2a9416c94918f0503943c17 . Licence: CC BY 4.0. Used as `hay-bales.glb`. Modified: decimated.
- "LOW POLY - SOVIET  APARTMENT BUILDING 8K" by Colin.Greenall. Source: https://sketchfab.com/3d-models/05229ac1d1f94e6c8cacaad91110c602 . Licence: CC BY 4.0. Used as `house-modern-b.glb`. Modified: decimated 10k to 2k, beige tint.
- "Young Palm" by The_Structure_World. Source: https://sketchfab.com/3d-models/2517eb623aea48c4b4cc5e96e1e3f971 . Licence: CC BY 4.0. Used as `palm-dead.glb`. Modified: derived from the young palm: fronds thinned, drooped and recoloured brown.
- "Young Palm" by The_Structure_World. Source: https://sketchfab.com/3d-models/2517eb623aea48c4b4cc5e96e1e3f971 . Licence: CC BY 4.0. Used as `palm-young.glb`. Modified: fronds/trunk kept, textures 256, scaled 3.6 m.
- "Reed Plants Pack" by Nicholas01. Source: https://sketchfab.com/3d-models/bc77ea5218e44f2dbc23b2a4aef0c898 . Licence: CC BY 4.0. Used as `reeds.glb`. Modified: rendered into one card texture, recoloured, 3 cards.
- Rocks composed from "Eroded Desert Rock" by bilgehan.korkmaz (https://sketchfab.com/3d-models/b6f6b255971d4b91bb708e406671535a), "HQ Big Rock" by not_lonely (https://sketchfab.com/3d-models/38090ffb26b345c185c615b51fb1beb6), "Rocks Set Stone Collection Scan" by perz_scans (links in the boulder rows) (https://sketchfab.com/3d-models/b45a40fd145c4b9ba7bc5351d344db17). Licence: CC BY 4.0. Used as `rocks-group-a.glb`. Modified: arranged by us; far = closed hulls.
- Rocks composed from "Eroded Desert Rock" by bilgehan.korkmaz (https://sketchfab.com/3d-models/b6f6b255971d4b91bb708e406671535a), "HQ Big Rock" by not_lonely (https://sketchfab.com/3d-models/38090ffb26b345c185c615b51fb1beb6), "Rocks Set Stone Collection Scan" by perz_scans (links in the boulder rows) (https://sketchfab.com/3d-models/b45a40fd145c4b9ba7bc5351d344db17). Licence: CC BY 4.0. Used as `rocks-group-b.glb`. Modified: arranged by us; far = closed hulls.
- "Dry bush" by Luissantos2. Source: https://sketchfab.com/3d-models/1c2983644d6243f7993c3d8cbd11fe0d . Licence: CC BY 4.0. Used as `shrub-dry.glb`. Modified: tinted.
- Rocks composed from "Eroded Desert Rock" by bilgehan.korkmaz (https://sketchfab.com/3d-models/b6f6b255971d4b91bb708e406671535a), "HQ Big Rock" by not_lonely (https://sketchfab.com/3d-models/38090ffb26b345c185c615b51fb1beb6), "Rocks Set Stone Collection Scan" by perz_scans (links in the boulder rows) (https://sketchfab.com/3d-models/b45a40fd145c4b9ba7bc5351d344db17). Licence: CC BY 4.0. Used as `stones-a.glb`. Modified: arranged by us; far = closed hulls.
- Rocks composed from "Eroded Desert Rock" by bilgehan.korkmaz (https://sketchfab.com/3d-models/b6f6b255971d4b91bb708e406671535a), "HQ Big Rock" by not_lonely (https://sketchfab.com/3d-models/38090ffb26b345c185c615b51fb1beb6), "Rocks Set Stone Collection Scan" by perz_scans (links in the boulder rows) (https://sketchfab.com/3d-models/b45a40fd145c4b9ba7bc5351d344db17). Licence: CC BY 4.0. Used as `stones-b.glb`. Modified: arranged by us; far = closed hulls.
- "Acacia tree" by evolveduk. Source: https://sketchfab.com/3d-models/bb14c2bb679b4d0bb1c578a27e2ddabf . Licence: CC BY 4.0. Used as `tree-acacia-a.glb`. Modified: leaf cards thinned, bark decimated, olive tint; far = stippled crossed cards.
- Made from `sketchfab/broadleaf.glb`, credited under models/sketchfab. Used as `tree-olive.glb`. Modified: decimated to 1500, grey-green tint.
- "POPLAR TREE - HIGHT TEXTURE LOW-POLY MODEL" by evseevdaniil0011. Source: https://sketchfab.com/3d-models/ec7c1d301bbc43dca5fe5f0650148d13 . Licence: CC BY 4.0. Used as `tree-poplar-a.glb`. Modified: cards thinned, 12 m.
- "POPLAR TREE 1 - HIGHT TEXTURE LOW-POLY MODEL" by evseevdaniil0011. Source: https://sketchfab.com/3d-models/efe675c4ebc843bfa7a5cf1f1ae2f0eb . Licence: CC BY 4.0. Used as `tree-poplar-b.glb`. Modified: cards thinned, 10 m.
- "Stone well" by longtail. Source: https://sketchfab.com/3d-models/885951c7fc0646f4bb5b136475ee2f6c . Licence: CC BY 4.0. Used as `well.glb`. Modified: rope removed, decimated, warm tint.
- "Photoscan Low-poly Construction Sand Pile" by martin.topolski. Source: https://sketchfab.com/3d-models/7a7533e1ecab4b1d96da55cc3ad9ad98 . Licence: CC BY 4.0. Used as `works-gravel.glb`. Modified: decimated, warm tint.
- "Desert Cliff 6" by WireframeArt. Source: https://sketchfab.com/3d-models/ed2e9c7e976e4768868481e4a5c63f6f . Licence: CC BY 4.0. Used as `cliff-tex.jpg`. Modified: texture of the cliffs: cropped, made seamless, strata added.

Made for this game, no third-party source: `agave.glb`, `cactus-tall.glb`, `fence-iron.glb`, `field-alfalfa.glb`, `flowers-poppy.glb`, `grass-dry.glb`, `grass-green.glb`, `grass-tall.glb`, `house-modern-a.glb`, `house-mountain-a.glb`, `house-mountain-b.glb`, `house-mountain-c.glb`, `house-ochre-a.glb`, `house-ochre-b.glb`, `house-ochre-c.glb`, `house-ochre-d.glb`, `house-ochre-e.glb`, `lamp-double.glb`, `lamp-single.glb`, `market-crates.glb`, `pole-power.glb`, `ruin-wall.glb`, `shop-a.glb`, `shop-b.glb`, `shop-c.glb`, `shrub-sage.glb`, `shrub-thorn.glb`, `sign-bend.glb`, `sign-direction.glb`, `sign-speed.glb`, `stop-food.glb`, `stop-garage.glb`, `stop-station.glb`, `tree-acacia-b.glb`, `wall-low.glb`, `works-barrier.glb`, `works-cone.glb`, `works-digger.glb`, `works-fence.glb`, `works-light.glb`, `kit-atlas.jpg`, `kit-atlas-256.jpg`. The signs, shop, station and stall names are invented.

Far versions of files already credited under models/sketchfab, rendered or simplified from them: `far/reuse-palm-tall.glb`, `far/reuse-palm-slim.glb`, `far/reuse-palm-pair.glb`, `far/reuse-pine.glb`, `far/reuse-broadleaf.glb`, `far/reuse-adobe-house.glb`, `far/reuse-taxi.glb`, `far/reuse-car-sedan.glb`, `far/reuse-car-hatch.glb`, `far/reuse-scooter.glb`.

## models/characters

`human.glb` (the body, faces, clothes, hair and accessories of every figure) is built from MakeHuman (http://www.makehumancommunity.org) data: base mesh, morph targets, skin weights, clothes, hair, shoes and eyebrows, released under CC0 1.0 by Data Collection AB, Joel Palmius and Jonas Hauquier, with clothes and hair from the MakeHuman community asset packs, also CC0 1.0, by Margaret Toigo, Elvaerwyn, culturalibre, RehmanPolanski, aethelraed, mindfront and wdg. The data files were taken from the `ara3d-data` 1.4.0 package (https://registry.npmjs.org/ara3d-data). `human-clips.glb` is retargeted from Quaternius's Universal Animation Library 1 and 2 (Standard), CC0 1.0 (https://opengameart.org/content/universal-animation-library and https://opengameart.org/content/universal-animation-library-2); the golf swing is keyed by the build script. Faces are invented. Built by `scripts/assets/buildCharacters.py`.

## models/sketchfab

These models come from Sketchfab and are licensed CC BY 4.0 (Creative Commons Attribution 4.0 International, http://creativecommons.org/licenses/by/4.0/) except the coin, which is CC0 1.0. Each was modified: its textures were resized (at most 256 or 512 px) and re-encoded, and unused data was removed, by `scripts/assets/optimizeGlb.mjs`. The same notes sit in the folder's `License.txt`.

- "Jerrycan" by abazibiz (https://sketchfab.com/abazibiz). Source: https://sketchfab.com/3d-models/jerrycan-95a8a60bef634725be13d7f091d828de . Licence: CC BY 4.0. Used as `jerrycan.glb`. Modified: textures resized to at most 256 px and re-encoded; repainted red, simplified to 2900 triangles, the normal map dropped; unused data removed.
- "Old Tool Box" by Марк (https://sketchfab.com/Mark-kon). Source: https://sketchfab.com/3d-models/old-tool-box-31b3d48ddc8f4b40a4099647fa016305 . Licence: CC BY 4.0. Used as `toolbox.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Tactical FIRST AID KIT" by Ruslan Koschey (https://sketchfab.com/ruskoschey). Source: https://sketchfab.com/3d-models/tactical-first-aid-kit-011c33c121284bc88bb765a85511dae1 . Licence: CC BY 4.0. Used as `first-aid.glb`. Modified: textures resized to at most 256 px and re-encoded; the red cross recoloured green, simplified to 2900 triangles, the normal map dropped; unused data removed.
- "Low Poly Tajine - Earthenware Pot" by SoapyCanine (https://sketchfab.com/SoapyCanine). Source: https://sketchfab.com/3d-models/low-poly-tajine-earthenware-pot-d94e461276e5447d809650a9afb52955 . Licence: CC BY 4.0. Used as `tajine.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed. The two materials packed into one texture.
- "Coin - Low Poly Medieval, CC0" by Avramania (https://sketchfab.com/Avramania). Source: https://sketchfab.com/3d-models/coin-low-poly-medieval-cc0-6c092b0c3aae431ba26556fb8af68d99 . Licence: CC0 1.0. Used as `coin.glb`. Modified: textures resized.
- "Wood Shipping Box (low poly)" by ehsan.avard (https://sketchfab.com/ehsan.avard). Source: https://sketchfab.com/3d-models/wood-shipping-box-low-poly-6606aaf169b74eb6908fbce1090ca248 . Licence: CC BY 4.0. Used as `crate.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Lowpoly Concrete Barrier" by qb (https://sketchfab.com/l0wpoly). Source: https://sketchfab.com/3d-models/lowpoly-concrete-barrier-e0fb4ba5ee434433bbdb4a16aaa2f8fb . Licence: CC BY 4.0. Used as `barrier.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed. Brand stencils painted out.
- "Hat gadi (Indian Hand Cart)" by 4mecharmi (https://sketchfab.com/4mecharmi). Source: https://sketchfab.com/3d-models/hat-gadi-indian-hand-cart-a108b5dd469045f182eabf41f10b0d26 . Licence: CC BY 4.0. Used as `cart.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Scooter Motorcycle" by NORBERTO-3D (https://sketchfab.com/norberto3d). Source: https://sketchfab.com/3d-models/scooter-motorcycle-53474287ff1045e49f82819f50b8736f . Licence: CC BY 4.0. Used as `scooter.glb`. Modified: textures resized to at most 256 px and re-encoded; brand badge painted out, simplified to 3000 triangles, the materials packed into one texture; unused data removed.
- "Low-poly Goat" by Zafflex (https://sketchfab.com/Zafflex). Source: https://sketchfab.com/3d-models/low-poly-goat-e08bb2e734004870b1ed4c21f111a854 . Licence: CC BY 4.0. Used as `goat.glb`. Modified: textures resized to at most 512 px and re-encoded; unused data removed.
- "Low poly Desert Rocks asset pack" by Gibbonsoft (https://sketchfab.com/toastandthecity). Source: https://sketchfab.com/3d-models/low-poly-desert-rocks-asset-pack-f4200e8f693e49a28b59dd7f18e8dc65 . Licence: CC BY 4.0. Used as `rocks.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Racetrack tire stack standard (v2)" by mira9 (https://sketchfab.com/mira9). Source: https://sketchfab.com/3d-models/racetrack-tire-stack-standard-v2-65cc7bcf581646a3bc42cf31d0580bcb . Licence: CC BY 4.0. Used as `tyres.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Traffic cone (Game ready)" by PT34 (https://sketchfab.com/PT34). Source: https://sketchfab.com/3d-models/traffic-cone-game-ready-8cdac192abd044988c314eeb6377a3a0 . Licence: CC BY 4.0. Used as `cone.glb`. Modified: textures resized to at most 256 px and re-encoded; one cone kept, simplified to 1700 triangles, the normal map dropped; unused data removed.
- "[Free] Modular Cliffs" by SimplePolygon (https://sketchfab.com/SimplePolygon). Source: https://sketchfab.com/3d-models/free-modular-cliffs-954738987a9443a99bc5a0e4825dce04 . Licence: CC BY 4.0. Used as `cliffs.glb`. Modified: textures resized to at most 512 px and re-encoded; unused data removed.
- "Desert Village" by Lucas Philippe (https://sketchfab.com/lucasphilippe). Source: https://sketchfab.com/3d-models/desert-village-cf52f4fcba9f493284fbcc1d446f7446 . Licence: CC BY 4.0. Used as `kasbah.glb`. Modified: textures resized to at most 512 px and re-encoded; unused data removed.
- "Arabic mosque" by milkmanfromhell (https://sketchfab.com/milkmanfromhell). Source: https://sketchfab.com/3d-models/arabic-mosque-e04f80ea13a94f879e7a26b1628e1a21 . Licence: CC BY 4.0. Used as `mosque.glb`. Modified: textures resized to at most 512 px and re-encoded; unused data removed.
- "Low Poly Market Stall 1" by jjmax30 (https://sketchfab.com/jjmax30). Source: https://sketchfab.com/3d-models/low-poly-market-stall-1-2735bf5e9dd84a50827496c755b313a8 . Licence: CC BY 4.0. Used as `stall.glb`. Modified: textures resized to at most 512 px and re-encoded; unused data removed.
- "Mountains" by DJMaesen (https://sketchfab.com/bumstrum). Source: https://sketchfab.com/3d-models/mountains-62c8d97529e64437a52ac42c41339a01 . Licence: CC BY 4.0. Used as `mountains.glb`. Modified: textures resized to at most 512 px and re-encoded; unused data removed.
- "Arab Headdress" by effacestudios (https://sketchfab.com/effacestudios). Source: https://sketchfab.com/3d-models/arab-headdress-205773879931426c975ce9005274ca81 . Licence: CC BY 4.0. Used as `headdress.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Treedent gum tube": original model and label made for this game (no third-party art). Used as `treedent.glb`.
- "Fromage blanc tub": original model and label made for this game (no third-party art). Used as `fromage-blanc.glb`.
- "Koke Zero can": original model and label made for this game (no third-party art). Used as `koke-zero.glb`.
- "Old Ammo Crate" by SuperMopsek (https://sketchfab.com/pajamakeke). Source: https://sketchfab.com/3d-models/old-ammo-crate-6a834e917e4f4194a29e9f66e6915d8a . Licence: CC BY 4.0. Used as `ammo.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "PB (Pistol with suppressor)" by Ecler (https://sketchfab.com/ecler). Source: https://sketchfab.com/3d-models/pb-pistol-with-suppressor-4a03720f14394717a5f49faf9cbb6546 . Licence: CC BY 4.0. Used as `gun.glb`. Modified: textures resized to at most 512 px and re-encoded; simplified to 3000 triangles, the materials packed into one texture; unused data removed.
- "Combat Knife" by OverLord (https://sketchfab.com/San.Dro). Source: https://sketchfab.com/3d-models/combat-knife-48e00da7aeb94530a5d0e0c3d58ca274 . Licence: CC BY 4.0. Used as `knife.glb`. Modified: textures resized to at most 256 px and re-encoded; simplified to 1200 triangles, the materials packed into one texture; unused data removed.
- "First Person arms" by DJMaesen (https://sketchfab.com/bumstrum). Source: https://sketchfab.com/3d-models/first-person-arms-e3c42c05b22944e5839deb8e003f0987 . Licence: CC BY 4.0. Used as `arms.glb`. Modified: textures resized to at most 512 px and re-encoded; posed round the pistol, split into a left and a right arm, the skin and sleeve textures made neutral so that each friend tints them, a flat strip added under the texture for bare forearms; unused data removed.
- "Karambit" by Diamonddogkz (https://sketchfab.com/Diamonddogkz). Source: https://sketchfab.com/3d-models/karambit-dfd7606f189a413681305a39b8841ce8 . Licence: CC BY 4.0. Used as `karambit.glb`. Modified: textures resized to at most 256 px and re-encoded; simplified to 2600 triangles; unused data removed.
- "Tactical Plate Carrier Vest - Game Ready" by Exactly (https://sketchfab.com/txyrm70). Source: https://sketchfab.com/3d-models/tactical-plate-carrier-vest-game-ready-3b51e6329dbb4b0aa14e43f12eb6c42a . Licence: CC BY 4.0. Used as `vest.glb`. Modified: textures resized to at most 384 px and re-encoded; the flag patch and a crest painted out, simplified to 3000 triangles; unused data removed.
- "Balaclava" by Alexander Kurmanin (https://sketchfab.com/kurmanin). Source: https://sketchfab.com/3d-models/balaclava-da7ccabba333455db76ecf22c39e341f . Licence: CC BY 4.0. Used as `skimask.glb`. Modified: textures resized to at most 256 px and re-encoded; simplified to 2600 triangles; unused data removed.
- "Pine tree" by Andriy Shekh (https://sketchfab.com/sheh5262). Source: https://sketchfab.com/3d-models/pine-tree-e52769d653cd4e52a4acff3041961e65 . Licence: CC BY 4.0. Used as `pine.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Leaf Tree - PS1 Low Poly" by Wersaus33 (https://sketchfab.com/wersaus33). Source: https://sketchfab.com/3d-models/leaf-tree-ps1-low-poly-d799c08100974e1ba352fcd646cb0694 . Licence: CC BY 4.0. Used as `broadleaf.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Desert House" by Avgust9 (https://sketchfab.com/Avgust9). Source: https://sketchfab.com/3d-models/desert-house-dfd9dd93d3ed4e8eae1b1b4c2659857e . Licence: CC BY 4.0. Used as `adobe-house.glb`. Modified: textures resized to at most 512 px and re-encoded; unused data removed.
- "Ait Ben Haddou" by Bart Huylebroeck (https://sketchfab.com/BartHuylebroeck). Source: https://sketchfab.com/3d-models/ait-ben-haddou-17530a423853483b8023e95fc1a5c05a . Licence: CC BY 4.0. Used as `kasbah-abh.glb`. Modified: textures resized to at most 512 px and re-encoded; unused data removed.
- "Generic 80s european car" by Henry VIII (https://sketchfab.com/henryviii). Source: https://sketchfab.com/3d-models/generic-80s-european-car-af108d4773df4722a62420f65dd5b8fe . Licence: CC BY 4.0. Used as `car-hatchback.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Minicab 2005 (modified)" by own.guest (https://sketchfab.com/own.guest). Source: https://sketchfab.com/3d-models/mitsubishi-minicab-2005-0203f5e1bda44380914a2280e4d99689 . Licence: CC BY 4.0. Used as `car-minicab.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed; brand emblems and plate text painted out of the texture.
- "Sofa low poly" by nerk2184 (https://sketchfab.com/nerk2184). Source: https://sketchfab.com/3d-models/b32ed6ecfb5b4beab553646ea3d5a5c8 . Licence: CC BY 4.0. Used as `couch.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Island counter" by sillypyxl (https://sketchfab.com/sillypyxl). Source: https://sketchfab.com/3d-models/bab4f1912c9f457491c251764571b557 . Licence: CC BY 4.0. Used as `kitchen-island.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Dining Table" by DKDTheGreat1 (https://sketchfab.com/DKDTheGreat1). Source: https://sketchfab.com/3d-models/4db08c2a400246e9870961c50c22b25e . Licence: CC BY 4.0. Used as `dining-set.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Bed" by Ankledot (https://sketchfab.com/Ankledot). Source: https://sketchfab.com/3d-models/679c0f112f894623917b0599e9bb9d17 . Licence: CC BY 4.0. Used as `bed.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed; scaled to metres.
- "Laptop (modified)" by senthil123 (https://sketchfab.com/senthil123). Source: https://sketchfab.com/3d-models/426afac17c664f1a9e3224394024fb7e . Licence: CC BY 4.0. Used as `laptop.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed; recoloured silver (the logo on the screen painted out).
- "Sun lounger 3D" by rodestrela (https://sketchfab.com/rodestrela). Source: https://sketchfab.com/3d-models/974e74f55bbd4dc9a85c4a48fc987a18 . Licence: CC BY 4.0. Used as `pool-lounger.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed; scaled to metres.
- "Parasol lowpoly - beach umbrella" by Harold.Llanos (https://sketchfab.com/Harold.Llanos). Source: https://sketchfab.com/3d-models/bac8486298ab41ab884fccb867f1527b . Licence: CC BY 4.0. Used as `parasol.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed; the file holds two parasols and the game draws one.
- "Low-Poly ATM machine" by ktarsis (https://sketchfab.com/ktarsis). Source: https://sketchfab.com/3d-models/98e9f3eb3dad48428731c11177c01e99 . Licence: CC BY 4.0. Used as `atm.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Simple 90's Kiosk" by Vagabondare (https://sketchfab.com/Vagabondare). Source: https://sketchfab.com/3d-models/a04e69a838054f7cb39a635943ab9b0d . Licence: CC BY 4.0. Used as `shop-kiosk.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Tennis court" by burunduk (https://sketchfab.com/burunduk). Source: https://sketchfab.com/3d-models/5b03a0fe8c324f35816523b8ac35eae4 . Licence: CC BY 4.0. Used as `tennis-court-net.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed; the game stretches it to a pickleball court.
- "Treadmill - Household Props Challenge" by Pixel-bit (https://sketchfab.com/Pixel-bit). Source: https://sketchfab.com/3d-models/cdb3a9f5c21f40d8bb4bd938edbac826 . Licence: CC BY 4.0. Used as `treadmill.glb`. Modified: textures resized to at most 256 px and re-encoded; unused data removed.
- "Golf Ball" by germydan (https://sketchfab.com/germydan). Source: https://sketchfab.com/3d-models/5f158949c1084575abf02437f6b43028 . Licence: CC BY 4.0. Used as `golf-ball.glb`. Modified: textures resized to at most 96 KB and re-encoded; unused data removed.
- "Golf driver (modified)" by paulekins2007 (https://sketchfab.com/paulekins2007). Source: https://sketchfab.com/3d-models/805c5f9ed00b4f30a84ee272f156fddb . Licence: CC BY 4.0. Used as `golf-driver.glb`. Modified: textures resized to at most 256 px and re-encoded; one club of the bundle kept (head and shaft), the other three removed; the brand marks painted out of the head texture.
- "Ticket Booth" by daedalJS (https://sketchfab.com/daedalJS). Source: https://sketchfab.com/3d-models/7e12559eed534b5699c4262e7e1a6bb1 . Licence: CC BY 4.0. Used as `rental-booth.glb`. Modified: textures resized to at most 512 px and re-encoded; unused data removed.
- "Airport Building" by Gerhald (https://sketchfab.com/Gerhald). Source: https://sketchfab.com/3d-models/31f007ca421840509221c3c7a1db8622 . Licence: CC BY 4.0. Used as `terminal.glb`. Modified: textures resized to at most 512 px and re-encoded; welded and quantised (KHR_mesh_quantization) to cut its size.
- "Six-seat buggy": original model and decals made for this game (no third-party art). Used as `buggy.glb`.
- "Six-seat buggy": original model and decals made for this game (no third-party art). Used as `buggy-phone.glb`.
- "Tent Arab" by omarme37 (https://sketchfab.com/omarme37). Source: https://sketchfab.com/3d-models/f3bb254a2fbe449e9450fe999a538d0a . Licence: CC BY 4.0. Used as `desert-tent.glb`. Modified: simplified to about 18,000 triangles, untextured; the game tints the canopy sand and adds a red stripe in code.
- "camel" by omarme37 (https://sketchfab.com/omarme37). Source: https://sketchfab.com/3d-models/44ef2ea4b50a49e395e5e3ebbdc99f98 . Licence: CC BY 4.0. Used as `camel.glb`. Modified: simplified to about 9,000 triangles, texture resized to 512 px; no animation.
- "Ṭawla" by Oussama Laabidate (https://sketchfab.com/laabidate). Source: https://sketchfab.com/3d-models/aada3f7586db4cf5a86c19148bfbcf02 . Licence: CC BY 4.0. Used as `low-table.glb`. Modified: simplified to about 4,400 triangles, texture resized to 512 px.
- "Japanese Zabuton" by Geraldo Pratama Wahyu Teddy (https://sketchfab.com/juyo). Source: https://sketchfab.com/3d-models/016627cce41a42cfb48db34becd7cbd8 . Licence: CC BY 4.0. Used as `floor-cushion.glb`. Modified: simplified to about 4,200 triangles, textures resized to 512 px; the game scales it to a floor cushion.
- "Gold Hotel Luggage Trolley (modified)" by iDamian (https://sketchfab.com/iDamian). Source: https://sketchfab.com/3d-models/d89f1bba5e62451d9d11eaf599a6542b . Licence: CC BY 4.0. Used as `luggage-trolley.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; simplified to 30% of triangles; the original title named a brand and a game, so the credit gives a modified title.
- "Suitcase" by arlinetjandra (https://sketchfab.com/arlinetjandra). Source: https://sketchfab.com/3d-models/f191029a9ea5487daa65761e65be3b88 . Licence: CC BY 4.0. Used as `suitcase-rolling.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; simplified to 40% of triangles.
- "Suitcases" by Olli_one (https://sketchfab.com/Olli_one). Source: https://sketchfab.com/3d-models/998cccab49ed496586994d9f4774daa0 . Licence: CC BY 4.0. Used as `suitcase-stack.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Airport baggage equipment (cart) lowpoly" by menX1151 (https://sketchfab.com/menX1151). Source: https://sketchfab.com/3d-models/7ae8444bb5044376a04ee7bb0664ff39 . Licence: CC BY 4.0. Used as `baggage-cart.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Furniture Pack For Summer Caffe FREE" by kozlovchik (https://sketchfab.com/kozlovchik). Source: https://sketchfab.com/3d-models/441daec1a1f149698a88694780151b94 . Licence: CC BY 4.0. Used as `cafe-set.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Trash Can" by longtail (https://sketchfab.com/longtail). Source: https://sketchfab.com/3d-models/f61aeec14ff441abb0f6add5485a2e90 . Licence: CC BY 4.0. Used as `bin.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; 1 of 4 bins kept.
- "Traffic cone (Game ready)" by PT34 (https://sketchfab.com/PT34). Source: https://sketchfab.com/3d-models/8cdac192abd044988c314eeb6377a3a0 . Licence: CC BY 4.0. Used as `traffic-cone.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; simplified to 85% of triangles.
- "Fence Barricade 03" by rocz3d (https://sketchfab.com/rocz3d). Source: https://sketchfab.com/3d-models/2a09091d4e7b4539abe03f6a50762409 . Licence: CC BY 4.0. Used as `crowd-barrier.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Road Barrier" by sousinho (https://sketchfab.com/sousinho). Source: https://sketchfab.com/3d-models/85b489ac36344ca9af98a78ecffa186f . Licence: CC BY 4.0. Used as `boom-gate.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Modern Bench 1" by luca3d (https://sketchfab.com/luca3d). Source: https://sketchfab.com/3d-models/caa4515e36444e4c8c100296463e83c1 . Licence: CC BY 4.0. Used as `bench-modern.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Airport Seats" by Its_Bucks (https://sketchfab.com/Its_Bucks). Source: https://sketchfab.com/3d-models/abf141b715274340bef239a1a9930641 . Licence: CC BY 4.0. Used as `seats-row.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; simplified to 40%.
- "Street Bollard" by FameProductions (https://sketchfab.com/FameProductions). Source: https://sketchfab.com/3d-models/9b9db79ae21c4e118423efae658e7fb7 . Licence: CC BY 4.0. Used as `bollard-post.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "T - Bollard" by Sebastian.Hamish.Webster (https://sketchfab.com/Sebastian.Hamish.Webster). Source: https://sketchfab.com/3d-models/e7e5f9b0c9c046869e81dd2fecd9dbc1 . Licence: CC BY 4.0. Used as `delineator.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Street lamp (low poly)" by pinokio21 (https://sketchfab.com/pinokio21). Source: https://sketchfab.com/3d-models/17e2bc2ec7de42d08d98e3a6c886a8b2 . Licence: CC BY 4.0. Used as `lamp-post.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; emissive texture kept (it carries the colour).
- "Arabic Palmtree" by rodrigogelmi (https://sketchfab.com/rodrigogelmi). Source: https://sketchfab.com/3d-models/d76f0654b92d4cf994b528555525219b . Licence: CC BY 4.0. Used as `palm-tall.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Coconut Tree Low poly" by ar.jethin (https://sketchfab.com/ar.jethin). Source: https://sketchfab.com/3d-models/8c5d6b661b2f4c37834d87cd187eb907 . Licence: CC BY 4.0. Used as `palm-slim.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Palm Trees" by yadrogames (https://sketchfab.com/yadrogames). Source: https://sketchfab.com/3d-models/55690379305145488e20afb05fc687e6 . Licence: CC BY 4.0. Used as `palm-pair.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; 1 of 4 palm groups kept (the two-trunk tree).
- "Garden Urn" by longtail (https://sketchfab.com/longtail). Source: https://sketchfab.com/3d-models/c0c7f5fa24704a23b0f3cbdd689b8176 . Licence: CC BY 4.0. Used as `planter-urn.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Fountain" by yorre.detavernier (https://sketchfab.com/yorre.detavernier). Source: https://sketchfab.com/3d-models/8580500134194ba5be3f6df7593049f2 . Licence: CC BY 4.0. Used as `fountain.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Animated Flag" by noears6 (https://sketchfab.com/noears6). Source: https://sketchfab.com/3d-models/3aa23ffa68cb4cbba1acfe983f8f4b4c . Licence: CC BY 4.0. Used as `flag-pole.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; animation, skin and joints removed; the flag texture (graffiti text) replaced by a flat red.
- "Mall Directories" by kapookkt (https://sketchfab.com/kapookkt). Source: https://sketchfab.com/3d-models/f33eda5033e44b18a74bb0493d0ba952 . Licence: CC BY 4.0. Used as `wayfinding-totem.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Airport Boarding Gate Sign" by ellisfossett504 (https://sketchfab.com/ellisfossett504). Source: https://sketchfab.com/3d-models/ff9f998adff745ddb95dea8f0b99e21d . Licence: CC BY 4.0. Used as `sign-gate.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Airport Departure Board" by ellisfossett504 (https://sketchfab.com/ellisfossett504). Source: https://sketchfab.com/3d-models/82849aebd85c4c3c85b455c1e9f41037 . Licence: CC BY 4.0. Used as `arrivals-board.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Airport Toilet/Restroom Sign" by ellisfossett504 (https://sketchfab.com/ellisfossett504). Source: https://sketchfab.com/3d-models/562555b57b5540ed81e25593a2d62791 . Licence: CC BY 4.0. Used as `sign-wc.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Bus stop" by Mentailst (https://sketchfab.com/Mentailst). Source: https://sketchfab.com/3d-models/f0e7ff79b95d461bb69f5e927b5db062 . Licence: CC BY 4.0. Used as `bus-stop-glass.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Bus Stop - low" by milionna (https://sketchfab.com/milionna). Source: https://sketchfab.com/3d-models/977fe8fc309548299cbc537f382e1a03 . Licence: CC BY 4.0. Used as `bus-stop-shelter.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "E7 Taxi (modified)" by TSB3DMODELS (https://sketchfab.com/TSB3DMODELS). Source: https://sketchfab.com/3d-models/210f95a0ea374c4fbdd27849f8c3c7a0 . Licence: CC BY 4.0. Used as `taxi.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; door stickers painted out; the roof and door "TAXI" lettering stays (generic); yaw 180 so the front faces -Z; the original title named a car maker and a game, so the credit gives a modified title.
- "Passenger Van L2H3 GLX 2020 (modified)" by aeroux (https://sketchfab.com/aeroux). Source: https://sketchfab.com/3d-models/cddcf39773b84b62ac5f247d18eadda2 . Licence: CC BY 4.0. Used as `minibus.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; rotated 180 degrees so the front faces -Z; no readable emblem at the 256 px texture; the original title named a brand and a game, so the credit gives a modified title.
- "Low-Poly Sedan car" by scailman (https://sketchfab.com/scailman). Source: https://sketchfab.com/3d-models/aeb2699532b4402e8b75ec8888b800b9 . Licence: CC BY 4.0. Used as `car-sedan.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; simplified to 50%; chunky proportions (2.0 m tall for 4.5 m long) as modelled; yaw 180 so the front faces -Z. Phone copy `car-sedan-phone.glb`: merged into one vertex-coloured mesh and decimated.
- "Low Poly Small car" by scailman (https://sketchfab.com/scailman). Source: https://sketchfab.com/3d-models/ebe7c5e98a7448b5abb2eaf0cb22b766 . Licence: CC BY 4.0. Used as `car-hatch.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; simplified to 50%; chunky proportions as modelled; yaw 180 so the front faces -Z. Phone copy `car-hatch-phone.glb`: merged into one vertex-coloured mesh and decimated.
- "Simple 90's Kiosk" by Vagabondare (https://sketchfab.com/Vagabondare). Source: https://sketchfab.com/3d-models/a04e69a838054f7cb39a635943ab9b0d . Licence: CC BY 4.0. Used as `kiosk.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Small Guard Booth" by fdgasd7 (https://sketchfab.com/fdgasd7). Source: https://sketchfab.com/3d-models/422ec83e0bd64687a0026c67abb6bc07 . Licence: CC BY 4.0. Used as `guard-booth.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Low Poly Turnstiles" by anDDDres (https://sketchfab.com/anDDDres). Source: https://sketchfab.com/3d-models/12536f966f9048dcba7e33fa08d9d6b5 . Licence: CC BY 4.0. Used as `turnstile.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Man In Suit" by jetsu (https://sketchfab.com/jetsu). Source: https://sketchfab.com/3d-models/7668c90721144544b3a929edf9eeac9c . Licence: CC BY 4.0. Used as `person-suit.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; floor disc removed; static pose.
- "Parking Garage (Poly Style)" by tikoavp (https://sketchfab.com/tikoavp). Source: https://sketchfab.com/3d-models/e10ff37c35fa4f0b8f2f41130ea69195 . Licence: CC BY 4.0. Used as `building-garage.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; railings (23k tris) and car-measurement boxes removed: 26.9k -> 3.6k tris.
- "Airport Terminal 2 B116711973501063A0" by patrick.young (https://sketchfab.com/patrick.young). Source: https://sketchfab.com/3d-models/f2d4678a7fa8466b97dcdc9e250a0eca . Licence: CC BY 4.0. Used as `building-concourse.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "shopping mall" by kirsel91 (https://sketchfab.com/kirsel91). Source: https://sketchfab.com/3d-models/48fab4c47e2d465db3f43b6c3ca7c889 . Licence: CC BY 4.0. Used as `building-shop.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; no other change.
- "Containers Cabins" by ROGUEENGINEER (https://sketchfab.com/ROGUEENGINEER). Source: https://sketchfab.com/3d-models/d839483bc2c04404a562c0d6947f5171 . Licence: CC BY 4.0. Used as `building-rental-office.glb`. Modified: textures resized, normal/ORM maps dropped, welded and quantised; 1 of 4 container cabins kept (yellow, door + 2 windows).
- "Handpainted Terrace Set" by Ellemieke25 (https://sketchfab.com/Ellemieke25). Source: https://sketchfab.com/3d-models/c32c93f21ce749aba5c0ebe755221957 . Licence: CC BY 4.0. Used as `cafe-terrace.glb`. Modified: textures resized, normal maps dropped, welded and quantised; no other change (a parasol, a table and two chairs).
- "Hedge" by Ingenuitee (https://sketchfab.com/Ingenuitee). Source: https://sketchfab.com/3d-models/96bfd9a2cb854f239c5b58ead1fb431d . Licence: CC BY 4.0. Used as `hedge.glb`. Modified: textures resized, normal maps dropped, welded and quantised; scaled to 5 m long; the yellow plinth recoloured stone grey.
- "Wall low poly" by ahmagh2e (https://sketchfab.com/ahmagh2e). Source: https://sketchfab.com/3d-models/98ff2cd52fee41e09ca846e5bbd0521d . Licence: CC BY 4.0. Used as `wall-low.glb`. Modified: textures resized, normal maps dropped, welded and quantised; the two loose pillars removed (panel and cap kept).
- "Low Poly Mountain Free" by lowpolyartwork (https://sketchfab.com/lowpolyartwork). Source: https://sketchfab.com/3d-models/dabda46f9be2416c93a4b584be17786b . Licence: CC BY 4.0. Used as `mountains-peaks.glb`. Modified: textures resized, welded and quantised; scaled to 500 m wide; vertex colours, snowy tops.
- "Mountain low poly For distant mountains" by ahmagh2e (https://sketchfab.com/ahmagh2e). Source: https://sketchfab.com/3d-models/cb7f28b5ee0e4ddfb12700ff9d9d35c8 . Licence: CC BY 4.0. Used as `mountain-massif.glb`. Modified: textures resized to 512 px; simplified to 50%; scaled to 600 m.
- "Djamaa Djedid - 3D Model of an Iconic Mosque" by algiersthewhite (https://sketchfab.com/algiersthewhite). Source: https://sketchfab.com/3d-models/7617f7d2987e4479b057bf7fa394b251 . Licence: CC BY 4.0. Used as `mosque-minaret.glb`. Modified: textures resized, welded and quantised; scaled to 30 m tall; tinted warm sandstone.
- "Minaret" by fr0m_1ns1d3 (https://sketchfab.com/fr0m_1ns1d3). Source: https://sketchfab.com/3d-models/bde6dcab0a89413eba4422da59f19cef . Licence: CC BY 4.0. Used as `minaret-slim.glb`. Modified: textures resized to 256 px, welded and quantised; scaled to 25 m tall; tinted warm sandstone.
- "Guard Booth with interior" by castleonsandYT (https://sketchfab.com/castleonsandYT). Source: https://sketchfab.com/3d-models/181cd7b921c14f70ba5b64d3f4fdd8db . Licence: CC BY 4.0. Used as `booth-guard.glb`. Modified: textures resized to 256 px; simplified to 85%; meshes joined by material.
- "Draincover" by ellisrb (https://sketchfab.com/ellisrb). Source: https://sketchfab.com/3d-models/5cb1dfd31a3d491a8ce3940caa5ec175 . Licence: CC BY 4.0. Used as `drain-grate.glb`. Modified: textures resized to 512 px, normal maps dropped; no other change.
- "Manhole" by bumstrum (https://sketchfab.com/bumstrum). Source: https://sketchfab.com/3d-models/bbf5c9aa04c24fbaba328728d955777d . Licence: CC BY 4.0. Used as `manhole.glb`. Modified: textures resized to 512 px, normal maps dropped; no other change.
- "Taxi stylized lowpoly" by strielecki (https://sketchfab.com/strielecki). Source: https://sketchfab.com/3d-models/7bfb46d51c3a432ca6b33b439f4dea1e . Licence: CC BY 4.0. Used as `taxi-yellow.glb`. Modified: textures resized to 512 px; yaw 180 so the front faces -Z; the roof and door "TAXI" lettering and the plate are generic.
- "Suitcase" by sergeilihandristov (https://sketchfab.com/sergeilihandristov). Source: https://sketchfab.com/3d-models/73505b69be8f4be09194deafdd96c684 . Licence: CC BY 4.0. Used as `suitcase-brown.glb`. Modified: textures resized; meshes joined by material (fewer draw calls).
- "Old Suitcase // Game Ready" by Xlay3D (https://sketchfab.com/Xlay3D). Source: https://sketchfab.com/3d-models/1c927d3999e643bcaba078f03b7b2ee7 . Licence: CC BY 4.0. Used as `suitcase-trunk.glb`. Modified: textures resized; meshes joined by material (fewer draw calls).

## models/villa

The villa's furniture and fittings (step 43d). `near/` is drawn on desktop and `phone/` (same triangles, smaller textures) on phones; a model keeps its file name in both. Models by others are licensed CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/) and were modified as noted.

- "French Door Refrigerator - Stainless" by Smokahontas. Source: https://sketchfab.com/3d-models/ebe62ed6dd9b446a9c9b7d7d6a8086e7 . Licence: CC BY 4.0. Used as `fridge.glb`. Modified: reduced, textures resized.
- "FREE Rectangular Cooker Hood 60 X 40 cm" by marcin_malcherek. Source: https://sketchfab.com/3d-models/a3ec10632d83426aaa5dad54422a6aec . Licence: CC BY 4.0. Used as `cooker-hood.glb`. Modified: reduced, textures resized.
- "Modular kitchen cabinets" by sauti. Source: https://sketchfab.com/3d-models/4b765920f7c34676acda91c0bfd87abd . Licence: CC BY 4.0. Used as `kitchen-dresser.glb`. Modified: two tall glazed units split from the set, repainted off-white.
- "Wall pan rack" by sousinho. Source: https://sketchfab.com/3d-models/30670ee10e524344bad2030a7833c8d6 . Licence: CC BY 4.0. Used as `pan-rack.glb`. Modified: reduced, textures resized.
- "Fruit Bowl" by meerschaumdigital. Source: https://sketchfab.com/3d-models/373c679b7bd644aea12373945834e973 . Licence: CC BY 4.0. Used as `fruit-bowl.glb`. Modified: reduced, textures resized.
- "Bread" by topfrank2013. Source: https://sketchfab.com/3d-models/35c647c3231b4d7ba3dfdc1d0ba4d036 . Licence: CC BY 4.0. Used as `bread.glb`. Modified: reduced, textures resized.
- "Pots And Pans Kitchen Set" by alekswistle12. Source: https://sketchfab.com/3d-models/8fcb576caba0460b903a562e889a37b3 . Licence: CC BY 4.0. Used as `pots-pans.glb`. Modified: one pan and one pot kept.
- "Bar stool" by zhmyhers. Source: https://sketchfab.com/3d-models/e319d61521a64d1c91d77552ce5f5047 . Licence: CC BY 4.0. Used as `bar-stool.glb`. Modified: reduced, textures resized.
- "Velvet Chair" by grapxly. Source: https://sketchfab.com/3d-models/b3c2196f2bf943b281ae4448c9279b6f . Licence: CC BY 4.0. Used as `velvet-chair.glb`. Modified: recoloured dark green.
- "Modern Dining Room Table Set" by shooter24994. Source: https://sketchfab.com/3d-models/fc73e8d591ba45f8a3b369596593dcf5 . Licence: CC BY 4.0. Used as `long-table.glb`. Modified: table only (chairs dropped), black top, brass details.
- "Gray L-Shaped Couch" by AleixoAlonso. Source: https://sketchfab.com/3d-models/f3a71dc05afb46f8a2fae64eba0acc64 . Licence: CC BY 4.0. Used as `corner-sofa.glb`. Modified: 82k reduced to 4k.
- "Giotto-C Coffee Table" by Digital_MHC. Source: https://sketchfab.com/3d-models/f440fa9d5c074f3aa6af5902c71d109d . Licence: CC BY 4.0. Used as `coffee-table.glb`. Modified: reduced, textures resized.
- "TV Stand" by wagnerlima07. Source: https://sketchfab.com/3d-models/b9c6fe06f20e41cc911952f2da866975 . Licence: CC BY 4.0. Used as `tv-unit.glb`. Modified: stand and TV combined.
- "Flat Screen Television" by hippostance. Source: https://sketchfab.com/3d-models/f90d4fb91dd34b6791e8d66d00f96591 . Licence: CC BY 4.0. Used as `tv-unit.glb`. Modified: stand and TV combined.
- "Bed" by buresin.eduard. Source: https://sketchfab.com/3d-models/94478363372f4ab592b338778b01549d . Licence: CC BY 4.0. Used as `bed.glb`. Modified: reduced, textures resized.
- "Modern Nightstand" by Mraz3D. Source: https://sketchfab.com/3d-models/65bf302726be4dbdb31fc9394cd83746 . Licence: CC BY 4.0. Used as `bedside-table.glb`. Modified: reduced, textures resized.
- "Wardrobe Dual" by andrej.grave. Source: https://sketchfab.com/3d-models/531560e036f64eec985fdf66508f6162 . Licence: CC BY 4.0. Used as `wardrobe.glb`. Modified: reduced, textures resized.
- "Briefcase empty (low poly, game ready)" by TampaJoey. Source: https://sketchfab.com/3d-models/a655a45905a4463d8a390def53a9a25e . Licence: CC BY 4.0. Used as `suitcase-open.glb`. Modified: shell recoloured brown; inside is empty foam.
- "Office Chair Modern" by thethieme. Source: https://sketchfab.com/3d-models/675f34f7304e4d92812a41e9750539aa . Licence: CC BY 4.0. Used as `office-chair.glb`. Modified: reduced, textures resized.
- "Computer Monitor Lowpoly Model" by marcoZakaria. Source: https://sketchfab.com/3d-models/1d4ee42eda804b02b05b63721921c1d7 . Licence: CC BY 4.0. Used as `monitor.glb`. Modified: screen blanked dark.
- "Monstera Deliciosa Potted Mid-Century plant" by ChubbyPanda. Source: https://sketchfab.com/3d-models/1ab9bf841df04c07b1819be596327629 . Licence: CC BY 4.0. Used as `plant-monstera.glb`. Modified: reduced, textures resized.
- "Solar Panel" by rivetech. Source: https://sketchfab.com/3d-models/83483a66f8974d7e8f2e7bbde518d606 . Licence: CC BY 4.0. Used as `solar-panel.glb`. Modified: reduced, textures resized.
- "BBQ Grills" by caboose3d. Source: https://sketchfab.com/3d-models/99f8e23e8d38459eb75a82d5092251af . Licence: CC BY 4.0. Used as `barbecue.glb`. Modified: gas grill only.
- "Tables And Chairs" by OfekDavid. Source: https://sketchfab.com/3d-models/7193b868ef684578afd230a59ef9be8f . Licence: CC BY 4.0. Used as `outdoor-dining.glb`. Modified: reduced, textures resized.
- "deck chair" by MaX3Dd. Source: https://sketchfab.com/3d-models/38de6171cbeb41c5bdc49c07df76ede9 . Licence: CC BY 4.0. Used as `deck-chair.glb`. Modified: reduced, textures resized.
- "Modern Outdoor Bollard Light" by ptl.king. Source: https://sketchfab.com/3d-models/da027f300b8541519dc1dc84f4f42468 . Licence: CC BY 4.0. Used as `garden-light.glb`. Modified: reduced, textures resized.
- "Dumbbell Rack" by MH.... Source: https://sketchfab.com/3d-models/868439c605cf441e83d54a5fcfd64ab6 . Licence: CC BY 4.0. Used as `weight-rack.glb`. Modified: mat removed.
- "FREE LowPoly Crossfit - Weight Bench 1" by 3dworldvibes. Source: https://sketchfab.com/3d-models/22f9da426b1e48619b7660e2e2886e4e . Licence: CC BY 4.0. Used as `gym-bench.glb`. Modified: reduced, textures resized.
- "Yoga Mats PSX" by Bonvikt. Source: https://sketchfab.com/3d-models/9f0abefee90647439d35e285b025f740 . Licence: CC BY 4.0. Used as `yoga-mat.glb`. Modified: one mat and its roll.

Made for this game, no third-party source: `cushion-teal.glb`, `cushion-red.glb`.

## models/camp

The files are in `near/` and, smaller, in `phone/`.

- "Nomad's Haven" by mana5677. Source: https://sketchfab.com/3d-models/d401552b1f414652a6220f18cc35217f . Licence: CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Used as `tent-small.glb`. Modified: recoloured sand canvas; textures resized.
- "Fire Pit (Game Ready / 2K PBR)" by meerschaumdigital. Source: https://sketchfab.com/3d-models/9490039432e94536b05ac5bd3406ed61 . Licence: CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Used as `fire-pit.glb`. Modified: warm stone tint; textures resized.
- "Woodpile (game ready asset)" by apariciosilva3D. Source: https://sketchfab.com/3d-models/fcd5d5993be64ca38ef8ae2926574874 . Licence: CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Used as `firewood.glb`. Modified: reduced, textures resized; textures resized.
- "Terracotta Pot" by Draft_Mach. Source: https://sketchfab.com/3d-models/3495b88f605a46c18d3edbfa802fe2a8 . Licence: CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Used as `jar-tall.glb`. Modified: terracotta tint; textures resized.
- "Ancient vase" by Eleanie. Source: https://sketchfab.com/3d-models/4bb5d53be21d4cbd9bf39fc4a8043cac . Licence: CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Used as `jar-vase.glb`. Modified: reduced, textures resized; textures resized.
- "Burlap Sack" by clockworkcreations. Source: https://sketchfab.com/3d-models/e3b01fcc08e745758e65b1a997d52bf2 . Licence: CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Used as `sack.glb`. Modified: reduced, textures resized; textures resized.
- "Hand Cart" by E.A.Cornell. Source: https://sketchfab.com/3d-models/46f64ce7a6614bf7b59e887d58bcbffa . Licence: CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Used as `handcart.glb`. Modified: reduced, textures resized; textures resized.
- `rug-camp-a.glb`: made for this game, no third-party source.
- `rug-camp-b.glb`: made for this game, no third-party source.
- `cushion-red.glb`: made for this game, no third-party source.
- `cushion-teal.glb`: made for this game, no third-party source.

## models/terminal

The other models of the folder are the project's own (no third-party content, no credit needed). The terminal loads them only with the arrival.

- "Couch" by victorberdugo1 (https://sketchfab.com/victorberdugo1). Source: https://sketchfab.com/3d-models/couch-20865e74c69a4a77b0fa81bc8d852906 . Licence: CC BY 4.0. Used as `lounge-chesterfield.glb`. Modified: decimated, textures reduced.
- "Santa Monica Lounge - armchair 3D lowpoly" by mustafasahinfb (https://sketchfab.com/mustafasahinfb). Source: https://sketchfab.com/3d-models/santa-monica-lounge-armchair-3d-lowpoly-8f66a8e01a6a40a48dd07e6312ad9368 . Licence: CC BY 4.0. Used as `lounge-armchair.glb`. Modified: scaled, recoloured terracotta, colour texture removed.
- "Lowpoly moroccan lantern" by n-malmberg (https://sketchfab.com/n-malmberg). Source: https://sketchfab.com/3d-models/lowpoly-moroccan-lantern-e9f56aaea13546ad8b889d5ccc47edd8 . Licence: CC BY 4.0. Used as `lantern.glb`. Modified: scaled, textures reduced, pierced brass.

## models/souk

The goods of the souk; phones load the `phone/` copies. The souk also reuses the cash machine, laptop, scooter and palm credited above.

- "Moroccon Babouche" by ramanrafiq (https://sketchfab.com/ramanrafiq). Source: https://sketchfab.com/3d-models/moroccon-babouche-8535f3461af64ac6a89ece76c9c7cab0 . Licence: CC BY 4.0. Used as `souk/near/babouche.glb` and `souk/phone/babouche.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Basket" by herda (https://sketchfab.com/herda). Source: https://sketchfab.com/3d-models/basket-a0b900d9de78485bad2534a88e2c19c4 . Licence: CC BY 4.0. Used as `souk/near/basket-tall.glb` and `souk/phone/basket-tall.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Rusty Bicycle" by zachiar (https://sketchfab.com/zachiar). Source: https://sketchfab.com/3d-models/rusty-bicycle-08d23d386ea54399bf56e5f01a392674 . Licence: CC BY 4.0. Used as `souk/near/bicycle.glb` and `souk/phone/bicycle.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Cat Low Poly" by lilyjoyhanna (https://sketchfab.com/lilyjoyhanna). Source: https://sketchfab.com/3d-models/cat-low-poly-88c519da2bdc485eac3f63e6e444a404 . Licence: CC BY 4.0. Used as `souk/near/cat.glb` and `souk/phone/cat.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Sleeping Cat On The Bed 1 - 3D scan" by albentan2012 (https://sketchfab.com/albentan2012). Source: https://sketchfab.com/3d-models/sleeping-cat-on-the-bed-1-3d-scan-ae07a741be6944e8ba5e2657069d3aaf . Licence: CC BY 4.0. Used as `souk/near/cat-asleep.glb` and `souk/phone/cat-asleep.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Dallah - Arabian Coffee pot" by CGDELUXE (https://sketchfab.com/CGDELUXE). Source: https://sketchfab.com/3d-models/dallah-arabian-coffee-pot-1aa080b38eb142688b14e49dc8701ae0 . Licence: CC BY 4.0. Used as `souk/near/coffee-pot.glb` and `souk/phone/coffee-pot.glb`. Modified: the display disc removed; decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Copper Tea Pot" by richardsp8.2 (https://sketchfab.com/richardsp8.2). Source: https://sketchfab.com/3d-models/copper-tea-pot-27f2ac58f7614f2796630bdc6f18ee2f . Licence: CC BY 4.0. Used as `souk/near/copper-pot.glb` and `souk/phone/copper-pot.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Mannequin Female Torso Stand" by patrickmatthew (https://sketchfab.com/patrickmatthew). Source: https://sketchfab.com/3d-models/mannequin-female-torso-stand-2c40edfc236141a3b320f46e08984a91 . Licence: CC BY 4.0. Used as `souk/near/dress-form.glb` and `souk/phone/dress-form.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "fez" by zeroual.elmehdi (https://sketchfab.com/zeroual.elmehdi). Source: https://sketchfab.com/3d-models/fez-d23d6744f40c4736812611a211a00579 . Licence: CC BY 4.0. Used as `souk/near/fez.glb` and `souk/phone/fez.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Jewellery Display" by MeroJin (https://sketchfab.com/MeroJin). Source: https://sketchfab.com/3d-models/jewellery-display-31564fee21444c76a67179e35a8cdff5 . Licence: CC BY 4.0. Used as `souk/near/jewel-bust.glb` and `souk/phone/jewel-bust.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Old Fruit Cart" by borcore (https://sketchfab.com/borcore). Source: https://sketchfab.com/3d-models/old-fruit-cart-d77e57b59be34c3ea0ee30b0b8fec82f . Licence: CC BY 4.0. Used as `souk/near/juice-cart.glb` and `souk/phone/juice-cart.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Mannequin (1900s): M size" by alekseimoskvin1 (https://sketchfab.com/alekseimoskvin1). Source: https://sketchfab.com/3d-models/mannequin-1900s-m-size-edce03ca9ee8410b8e0485504597389b . Licence: CC BY 4.0. Used as `souk/near/mannequin.glb` and `souk/phone/mannequin.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "perfume bottle" by elenakozlova479 (https://sketchfab.com/elenakozlova479). Source: https://sketchfab.com/3d-models/perfume-bottle-2318f02b3bfb4587bc6e50ea768b4e77 . Licence: CC BY 4.0. Used as `souk/near/perfume.glb` and `souk/phone/perfume.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Antique Ceramic Pottery" by conkin (https://sketchfab.com/conkin). Source: https://sketchfab.com/3d-models/antique-ceramic-pottery-662fb3735bfa48dc90e51c7ac36baae7 . Licence: CC BY 4.0. Used as `souk/near/pottery.glb` and `souk/phone/pottery.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Burlap Sack" by clockworkcreations (https://sketchfab.com/clockworkcreations). Source: https://sketchfab.com/3d-models/burlap-sack-e3b01fcc08e745758e65b1a997d52bf2 . Licence: CC BY 4.0. Used as `souk/near/sack.glb` and `souk/phone/sack.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Leather Bag" by maestronoov (https://sketchfab.com/maestronoov). Source: https://sketchfab.com/3d-models/leather-bag-c1969377971847a5aa98aab13613d424 . Licence: CC BY 4.0. Used as `souk/near/satchel.glb` and `souk/phone/satchel.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Vintage sewing machine" by halilkantarci (https://sketchfab.com/halilkantarci). Source: https://sketchfab.com/3d-models/vintage-sewing-machine-4f6c74f9f904439b8554078d1be14821 . Licence: CC BY 4.0. Used as `souk/near/sewing-machine.glb` and `souk/phone/sewing-machine.glb`. Modified: the maker's badges painted over; decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Old leather bag" by irs1182 (https://sketchfab.com/irs1182). Source: https://sketchfab.com/3d-models/old-leather-bag-45fccda8e74a4127b6a5c660dd1a86dd . Licence: CC BY 4.0. Used as `souk/near/shoulder-bag.glb` and `souk/phone/shoulder-bag.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Brown Sneakers" by yanix (https://sketchfab.com/yanix). Source: https://sketchfab.com/3d-models/brown-sneakers-e6c51d2e77d945d1a0efbca530fb4b5b . Licence: CC BY 4.0. Used as `souk/near/sneaker.glb` and `souk/phone/sneaker.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Moroccan Teapot" by medbunz (https://sketchfab.com/medbunz). Source: https://sketchfab.com/3d-models/moroccan-teapot-fc40e14297fa4bb59cf07e48271b46c5 . Licence: CC BY 4.0. Used as `souk/near/teapot.glb` and `souk/phone/teapot.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.
- "Old Wrist Watch DH" by twilightfox (https://sketchfab.com/twilightfox). Source: https://sketchfab.com/3d-models/old-wrist-watch-dh-438651fc63e84a8aaf5f58202a79c157 . Licence: CC BY 4.0. Used as `souk/near/watch.glb` and `souk/phone/watch.glb`. Modified: decimated, textures resized and re-encoded, normal and ORM maps dropped.

## textures/terminal

`zellige.jpg` and `plaster.jpg` are the project's own, drawn for this game.

## env

Sky HDRIs (1k, Radiance .hdr) from Poly Haven, https://polyhaven.com/hdris. Licence: CC0 1.0. Photography by Greg Zaal, sky edits by Jarod Guest.

| File | Poly Haven id | Author | Licence |
|---|---|---|---|
| `qwantani_dawn_puresky_1k.hdr` | `qwantani_dawn_puresky` | Greg Zaal (photography), Jarod Guest (processing) | CC0 1.0 |
| `kloofendal_48d_partly_cloudy_puresky_1k.hdr` | `kloofendal_48d_partly_cloudy_puresky` | Greg Zaal (original), Jarod Guest (sky edits) | CC0 1.0 |
| `qwantani_sunset_puresky_1k.hdr` | `qwantani_sunset_puresky` | Greg Zaal (photography), Jarod Guest (processing) | CC0 1.0 |
| `qwantani_dusk_2_puresky_1k.hdr` | `qwantani_dusk_2_puresky` | Greg Zaal (photography), Jarod Guest (processing) | CC0 1.0 |
| `qwantani_night_puresky_1k.hdr` | `qwantani_night_puresky` | Greg Zaal (photography), Jarod Guest (processing) | CC0 1.0 |
| `kloofendal_overcast_puresky_1k.hdr` | `kloofendal_overcast_puresky` | Greg Zaal (original), Jarod Guest (sky edits) | CC0 1.0 |

## textures/sand

Poly Haven `sand_01` (Sand 01), by Rob Tuytel. https://polyhaven.com/a/sand_01. CC0 1.0. 1k diffuse and normal (OpenGL) maps, re-encoded as JPEG.

## textures/asphalt

Poly Haven `asphalt_02` (Asphalt 02), by Rob Tuytel. https://polyhaven.com/a/asphalt_02. CC0 1.0. 1k diffuse and normal (OpenGL) maps, re-encoded as JPEG.

## textures/gravel

Poly Haven `gravel_ground_01` (Gravel Ground 01), by Rob Tuytel. https://polyhaven.com/a/gravel_ground_01. CC0 1.0. 1k diffuse and normal (OpenGL) maps, re-encoded as JPEG.

## textures/red-earth

Poly Haven `red_dirt_mud_01` (Red Dirt Mud 01), by Rob Tuytel. https://polyhaven.com/a/red_dirt_mud_01. CC0 1.0. 1k diffuse and normal (OpenGL) maps, re-encoded as JPEG.

## textures/pebbles

Poly Haven `river_small_rocks` (River Small Rocks), by Rob Tuytel (photography, processing) and Rico Cilliers (minor adjustment). https://polyhaven.com/a/river_small_rocks. CC0 1.0. 1k diffuse and normal (OpenGL) maps, re-encoded as JPEG.

## textures/paving-pavers

Poly Haven `concrete_pavers` (Concrete Pavers). https://polyhaven.com/a/concrete_pavers. CC0 1.0. Diffuse and normal (OpenGL) maps downscaled to 512 px and re-encoded as JPEG. Added in step 43a2.

## textures/paving-large

Poly Haven `large_grey_tiles` (Large Grey Tiles). https://polyhaven.com/a/large_grey_tiles. CC0 1.0. Diffuse and normal (OpenGL) maps downscaled to 512 px and re-encoded as JPEG. Added in step 43a2.

## textures/concrete

Poly Haven `concrete_floor_02` (Concrete Floor 02). https://polyhaven.com/a/concrete_floor_02. CC0 1.0. Diffuse and normal (OpenGL) maps downscaled to 512 px and re-encoded as JPEG. Added in step 43a2.

## textures/kerb

Poly Haven `granite_tile_04` (Granite Tile 04). https://polyhaven.com/a/granite_tile_04. CC0 1.0. Diffuse and normal (OpenGL) maps downscaled to 512 px and re-encoded as JPEG. Added in step 43a2.

## textures/grass

Poly Haven `leafy_grass` (Leafy Grass). https://polyhaven.com/a/leafy_grass. CC0 1.0. Diffuse and normal (OpenGL) maps downscaled to 512 px and re-encoded as JPEG. Added in step 43a2.

## sounds

See `sounds/LICENSE.md` for the source page, author and licence of every sound file.

## models/golf

- "Pub counter" by chris_models (https://sketchfab.com/chris_models). Source: https://sketchfab.com/3d-models/e3fe5390541649a0bb4dee299e3b07e7 . Licence: CC BY 4.0. Used as `bar-counter.glb` (desktop and phone versions). Modified: the counter only, its stools dropped; simplified; textures resized.
- "Bar stool" by zhmyhers (https://sketchfab.com/zhmyhers). Source: https://sketchfab.com/3d-models/e319d61521a64d1c91d77552ce5f5047 . Licence: CC BY 4.0. Used as `bar-stool.glb` (desktop and phone versions). Modified: simplified; textures resized.
- "Bar Stool High Table" by MelaSoliToll (https://sketchfab.com/MelaSoliToll). Source: https://sketchfab.com/3d-models/0baa106db71c488795d86f70b2febf5f . Licence: CC BY 4.0. Used as `high-table.glb` (desktop and phone versions). Modified: simplified; textures resized.
- "floor lamp" by li82545683 (https://sketchfab.com/li82545683). Source: https://sketchfab.com/3d-models/3e2a60cb3d2c42e5bdfab33d396f85e2 . Licence: CC BY 4.0. Used as `floor-lamp-modern.glb` (desktop and phone versions). Modified: simplified; textures resized.
