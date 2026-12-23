# Step 41d: the tailor and the souk (Monday, part 2)

Spec: `docs/superpowers/specs/2026-11-22-monday-design.md`, section 41d and "Settled after the builder check". Look: the art pass standard of `2026-11-23-world-art-pass-design.md` (nothing blocky, uneven ground, Sketchfab CC0 or CC BY models, credited, logos neutralised).

One world, `souk`, holds both: the tailor's shop stands on the entrance square, beside the parked Lodgy. This avoids a loading between two parts of the same walk.

## Fixed numbers

| Constant | Value |
|---|---|
| `SOUK_ITEM_PRICE` | fair price 100 to 1,500 dh, fixed per item |
| `HAGGLE_FIRST_FACTOR` | 2 (± 10 %, seeded) |
| `HAGGLE_ROUNDS` | 3 |
| `HAGGLE_INSULT_BELOW` | 0.3 of the seller's present price |
| `RUDE_REFUSAL_SECONDS` | 6 (a second refusal of the same seller within it) |
| `SELLERS_MAX_NEAR` | 3 for the group, 1 per friend |
| `SELLER_PAUSE_SECONDS` | 20 between two approaches to the same friend |
| `FAKE_CHANCE`, `FAKE_HAPPINESS` | 0.2, −5 |
| `BUY_HAPPINESS` | +5; +10 for a kind the friend likes; +15 for Huu's sneakers |
| `HOSTILE_CROWD`, `HOSTILE_SECONDS` | 2 crowd members, 30 s |
| `OUTFIT_PRICE` | 1,500 to 3,000 dh by picks |
| `OUTFIT_HAPPINESS` | +15 |

## Task 1: rules without a world (`shared/src/story/`)

`outfit.ts`: `OutfitPick { jacket, shirt, trousers, colour }`, three jackets, three shirts, two trousers, six colours; `outfitPrice(pick)`; `buyOutfit(week, id, pick)`, for `nandan` and `alexander` only (the design's Ishan and Sacha), from the bank, once a week, refused when the bank is short.

`souk.ts`: `SOUK_ITEMS` (at least 20: sneakers, bags, watches, clothes, perfume, lanterns, spices, slippers; parody names only), offers per friend, `startHaggle`, `counterOffer`, `settle`, all pure and seeded.
1. The seller's price never goes up, and never below the item's fair price.
2. A counter at or above his price is accepted at his price; between the fair price and his price it is accepted with a chance that grows with the offer, else he comes down; under 30 % he is offended and leaves.
3. After the last round he accepts or leaves.
4. Paying takes cash. The souk has an ATM.
5. A fake is decided at the sale and told after it.
6. Buying sets `lastSpend` (Alexander's trait).

`week.ts`: version 2 with `outfit: OutfitPick | null` and `souvenirs: string[]` per friend. A version 1 save is upgraded, its `morning` too; anything else is refused as today.

`days.ts`: Monday gets `tailor` (after `lunch`; skipped when both buyers are absent; done when each present buyer has bought or said "not today", which costs 5 happiness) and `souk` (after `lunch`), both with venue `souk`.

## Task 2: the souk world (`shared/src/courses/souk.ts`) 

1. A hand-built maze of about 120 × 90 m: entrance square with the parked Lodgy, the tailor's shop (a real interior with a waiting corner: tea, coffee, couch and laptop), then the spice square, leather alley, lantern street, shoe corner and jewellery lane. Our own layout, copied from no existing game or place.
2. Every area has at least two ways in, alleys are 2.6 to 5 m wide with a few 1.6 m passages, no dead end over 8 m, and one roof or stair shortcut.
3. Uneven ground: steps, ramps and sunken paving up to 1.2 m, walkable everywhere; solid stalls, walls and goods match their models within 10 cm (footprint sampled, not only outlined).
4. `areas: { id, box }[]` in the course: an area is visited when any friend stands in it. The souk goal is done when all five are visited and every present friend is within 6 m of the car.
5. Nobody can leave the map or get stuck: a flood fill from the car reaches every area, spot and seller post, and comes back.

## Task 3: sellers (`shared/src/sellers.ts`, stepped by the world)

1. 12 to 16 sellers at their stalls and about 20 crowd walkers on fixed loops; both walk on the enemy navigation grid at walking pace and never push a player.
2. At most `SELLERS_MAX_NEAR` approach. One stops 1.6 m from his friend and offers; he follows for at most 8 m, then gives up.
3. While haggling, the friend can walk away at any time, which ends it politely.
4. Attacked or rudely refused, he becomes a step 39 knife enemy with the two nearest crowd members; after 30 s without a victim, or when knocked out, they calm down and go back. The rest of the crowd steps aside.
5. Seeded and stepped in the server's world only; clients get them in the snapshot like enemies. Cost: at most 1 ms a tick with six players, measured.

## Task 4: the server (`room/story.ts`, `protocol.ts`)

1. The camp's lunch leads to `souk`; night anywhere leads home as today; the done souk goal leads to the villa after 5 s.
2. Messages: client `haggle { sellerId, action: 'refuse' | 'accept' | 'counter', amount? }` and `outfit { pick } | { decline: true }`; server `offer` to the friend concerned, `haggleResult` with the fake told, areas visited in `storyState`. All validated and rate-limited like the phone's.
3. The outfit is sent to everybody with the friend's appearance and kept in later days, a restart and a rejoin.
4. Everything is checked on the server: distance to the seller, cash, turn, price.

## Task 5: the client

1. Offer card: the item's picture, its price, refuse, accept, and a counter with a slider and quick steps; keyboard, mouse and touch; closing it is a polite refusal; it never covers the reticle or the touch controls.
2. Outfit picker with the friend's own character turning in the chosen clothes, live price and bank.
3. The outfit is drawn on the character everywhere (jackets, shirts and trousers from the existing outfit parts plus what is missing), in place of `top`.
4. Area names on screen on first entry, a five-box checklist and the car on the compass.
5. The world: rich stalls, hanging lanterns, rugs, spice cones, shoe walls, brass, awnings with light falling through, wires, cats; day and night; phone versions. At most 300 draw calls on desktop, 180 on phones; 8 and 4 MB of new files.
6. Bargaining, coins and crowd sounds from the existing sound code.

## Tests

One test at least per numbered rule above, first. Also: a v1 save opens as v2 with nothing lost; a whole Monday played by script with six and with one friend, with both buyers absent, with a fight in the souk, and with a player dropping mid-haggle; snapshot size with sellers under the limit; the day-lost restart gives the outfit money back.

Look, prices and how pushy the sellers feel are for the owner to judge.
