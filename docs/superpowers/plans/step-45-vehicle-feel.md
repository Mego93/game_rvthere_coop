# Step 45: vehicles faster and steadier

Design: [round 4](../specs/2026-12-22-round4-design.md), "Step 45".

## Values (before → after)

| Value | Lodgy | RV | Buggy |
|---|---|---|---|
| suspensionStiffness | 30 → 50 | 30 → 50 | 22 → 36 |
| suspensionCompression / Relaxation | 2.5 / 2 → 5 / 5.5 | 2.5 / 2 → 5 / 5.5 | 2.5 / 2.2 → 4 / 4.5 |
| suspensionRest (less sag, so the ride height stays) | 0.3 → 0.267 | 0.35 → 0.317 | 0.45 → 0.407 |
| comY | -0.2 → -0.3 | 0.1 → -0.1 | -0.25 → -0.35 |
| maxSpeed (m/s) | 33 → 42 | 15 → 25 | 33 → 39 |
| engineForce | 5000 | 7500 | 5000 |
| rollingForce (new) | 9500 | none | none |
| enginePower (W) | 80 000 → 160 000 | none | 95 000 → 140 000 |
| crawl (new) | none | speed 15, rest 0.35, springs 30 / 2.5 / 2 | none |

## Rules

1. `engineForce` is unchanged, so what can be climbed from rest is unchanged. `rollingForce` replaces it gradually from 6 to 11 m/s of forward speed.
2. The RV crawls where the ground pitches it more than 11 degrees, and inside the course's `lowGear` boxes (15 m before each pit at least 1 m deep or broken bridge to 10 m after it; shallow pits have none): its drive fades to `crawl.speed`, speed above `crawl.speed - 2` is shed at 20 m/s² while a wheel touches, and it has its pre-step-45 springs. Without this an RV at 80 km/h jumps the broken bridge and the winch is not needed.
3. Client: the body bob and camera shake are halved. "Vehicle sway" (default on, `localStorage` `lodgy.sway`) is a button in the run menu; off means no bob and no shake.
4. Follow camera rate 6 → 8, so it trails no further at the new speed. The dashboard gets a sixth gear (to 43 m/s). Engine sound already follows `maxSpeed`.
5. Target times are multiplied by the Lodgy's (Agafay: the buggy's) scripted time ratio and rounded to 5 s.

## Tests

- `vehicles.feel.test.ts`: 1-3 speed targets; 4 brake pitch; 5 slalom roll; 6 upright in a slalom up to top speed; 8-9 the RV keeps its speed through a shallow pit and crawls at a deep pit and a broken bridge; 7 no tunnelling through 0.2 m walls at 162 km/h.
- `sway.test.ts` 1-3; `bodyBob.test.ts` halved limits; `followCamera.test.ts` lag at 42 m/s; `dashboard.test.ts` sixth gear.
- Changed: see the commit messages.

## Tasks

- [x] Physics, scripted drivers, target times
- [x] Client: sway option, halved sway, camera, gears
