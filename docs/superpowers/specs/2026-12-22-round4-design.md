# Round 4: shooter interface, realistic items, faster vehicles, a richer airport

Status: the owner asked for each part on 2026-12-22 (their words are quoted). Mockups of the interface were shown and followed the owner's reference screenshot.

## Step 45: vehicles faster and steadier

Owner: "the vehicle should be faster, less wobbly (can be disabled in options)".

- Two causes of the wobble: soft suspension in the shared physics, and a visual body bob and camera shake on the client.
- Physics, for everyone: stiffer, better damped suspension and less body roll. Jumps and bumps must still be felt, and nothing may become easier to roll over.
- The RV keeps its old speed and springs on steep ground and around deep pits and broken bridges, so that they still need the winch.
- Speed targets (starting values, feel is the owner's call): Lodgy about 150 km/h (was about 119), 0-100 km/h in about 6 s; RV about 80 km/h (was 54); buggy about 140 km/h (was 117).
- Visual sway: halved by default. A new option "Vehicle sway" in the menu, on or off, remembered per device; off means no body bob and no camera shake from the vehicle.
- Medal and gold times are rescaled by the change in the scripted lap times, so that they stay as hard as they were.

## Step 46: shooter interface and realistic items

Owner: "the ui should be based off the Counter strike one", a screenshot, "exactly like this", "if possible from sketchfab, the models of weapon (or even the enemies)", "fetch for all items".

- The layout and conventions of a tactical shooter, in the game's own look. No Counter-Strike art, emblem, font file or model: models of that game on Sketchfab are ripped from it.
- **Layout:** no panels behind numbers, a soft dark fade at the top and bottom edges.
  - Top left: round radar with a thin ring, friends green, enemies red; the place name under it.
  - Top centre: the friends' faces with a health line, the clock in the middle, the day and hour or the medal target under it. A downed friend is grey with a countdown.
  - Top right: feed of shots, stabs, revives.
  - Bottom line: cash on the left, health with an underline and the shield beside it, a round Moroccan star emblem on a thin line in the middle, rounds on the right.
  - Right edge: held items as silhouettes with their key; the selected one larger and named.
  - Centre: a small green crosshair. A slim message bar below it for the current goal, checkpoints and prompts.
  - Driving: the emblem becomes the gear, the rounds become speed, fuel and condition.
  - Hold Tab: scoreboard (health, knockouts, revives, downs, cash, ping) and the day's goals. The server counts knockouts, revives and downs.
  - Shops: columns with number keys, same style.
  - Phone: same layout, smaller, clear of the touch buttons; tapping the faces opens the scoreboard.
  - Colour saffron on dark. Rubik and Inter stay.
- **First person:** hands and forearms in the friend's own sleeve and skin, holding the gun or the item.
- **Models:** original CC0 or CC BY models in one realistic style for the gun, the knives and every item (jerrycan, toolbox, first aid, tajine, treedent, fromage blanc, koke zero, ammo, crate, cart, barrier, cone, scooter). An existing Sketchfab model is replaced only by a clearly better one. Brands neutralised, artists credited, phone budgets kept.
- **Enemies:** the animated human with two or three outfits: vest, ski mask, cap and scarf variants.
- No new weapons here: rifles and shotguns change the balance and wait for the owner.

## Step 43a3: the airport terminal, inside and out

Owner: "inspire yourself from the terminal map of call of duty because it seems to be plain".

- What makes such a map good, not its layout: a busy walk-through interior, several levels, shops to fight through, long and short sight lines, a landmark aircraft, and an inside-outside loop. Our map stays Marrakech, with an own floor plan.
- **Interior:** the hall becomes the main play space, about 80 x 34 m and larger if the plan needs it: arrivals doors and baggage belts, passport booths and queue barriers, a duty-free shop and a book and sweets shop with real shelves, a café with counter and seats, a mezzanine lounge reached by stairs and a stopped escalator, toilets, information desk, flight board, posters, zellige tiles, carved plaster, lanterns, palms in pots.
- **Airside:** a glass front onto the apron with a parked airliner that can be entered by the jet bridge and crossed to a rear stair, baggage carts, a fuel truck, cones and lights.
- **Routes:** three ways from arrivals to the forecourt: through the shops, over the mezzanine, or out by the aircraft and round the apron. They cross at two places. Cover everywhere, no dead ends.
- Enemies and pickups are spread over the three routes. The outside district from steps 43a and 43a2 stays.
- Colliders follow the real walls, counters and shelves. Phones get fewer small props.
- Glass, reflections and lights are cheap versions on phones.

## Order

43b (characters, in review), 45 (vehicles, in parallel), 46 (interface and items), 43a3 (airport), then 43c, 43d, 41d, 40b, 41e+ and 44 as planned. Each ends at `needs sign-off`.

## Approaches considered

- Interface: restyle the current panels (quick, but still boxes) or rebuild the layout from the reference (chosen by the owner).
- Items: keep the mixed set, or one realistic set (chosen by the owner).
- Wobble: visual option only (the physics would still rock) or both (chosen).
- Airport: more props on the present map (tried in 43a2, still plain) or a play space inside the terminal (chosen).
