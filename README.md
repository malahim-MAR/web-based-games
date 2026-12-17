# Apex Rush

Stage 12 adds barrel rolls, flat spins and nitro rewards for landing stunts.
Choose from four cars and race three AI drivers over three laps.

## Freestyle scene preview

Select **Freestyle** on the starting grid or open `/freestyle.html` on the
Vite server. This first step previews the Palm Bay waterfront. Drag to look
around and double-click the scene to reset the camera. Switch between Day,
Sunset and Night to check the sky, skyline and reflections. Use the expand
button to hide the overlay, or **Racing** to return to the starting grid.
Vehicle selection and movement will come in later steps.

## Choose a track

Use **Choose track** beside **Start race** to see a preview and lap distance.
Selecting a route puts all four cars on its starting grid. Press Enter when
you're ready for the countdown.

| Circuit | Lap distance | What to expect |
| --- | --- | --- |
| Palm Bay | 1.67 km | A palm-lined city circuit with sweeping right turns at sunset |
| Red Mesa | 2.25 km | A long straight under a sandstone arch, then a fast left through the canyon |
| Frost Ridge | 1.55 km | Tight bends through a snowy pine forest beneath a gondola line |

Click the track name above the speedometer to pause and reopen the picker.
Escape resumes the current race. Choosing another course starts a fresh grid
with the same car. Each circuit remembers its lighting for the current session.

## Controls

| Key | Action |
| --- | --- |
| Enter | Start the countdown from the grid |
| W / ↑ | Accelerate, or brake when reversing |
| S / ↓ | Brake, then hold to reverse |
| A / ← and D / → | Steer left and right |
| Shift + steering | Drift at speed to charge nitro |
| Q | Barrel roll |
| E | Flat spin |
| Space | Hold to boost, release to save charge |
| R | Recover at the last validated checkpoint |
| M | Toggle sound |

Follow the yellow marker and the roadside chevrons. All three circuits have
16 m of road between the rails. Glancing hits let you slide along the edge.
Sharper hits cost more speed. The camera follows the car's heading, keeping
the horizon level as the suspension moves. It stays behind the car in
reverse and rises if a rail crowds the view. Select day, sunset, or night
to check the lighting. The upper-right control expands the view.

## Racing the field

You start fourth, with the three other cars ahead. Your current position
appears next to the lap counter. The orange dot on the map is your car and
the cyan dots are the opponents.

Each opponent follows the track at a different pace, adjusts its line in
traffic and slows for turns. Drivers ahead ease off and drivers behind push
harder. This adjustment changes their target speed. All four cars use the
same suspension, steering limits, guardrails and car-to-car collision rules.

Select **Start race**, press Enter, or hold W or ↑ to start the countdown.
You can hold the accelerator through 3–2–1. The car unlocks and the clock
starts at **GO!**, so your reaction time counts toward lap one.

Cross the stripe, pass all 11 checkpoints in order, then cross the stripe
again to record a lap. The yellow dot on the map marks the next gate.
Going backward through a gate gives no credit. Recovery preserves the
current time and progress. Use the circular arrow to restart the race.

After lap three, the results show your finishing position, total time, the
fastest lap of this race and all three lap times. Choose **Race again** for
a fresh countdown, **Choose car** for the garage or **Choose track** to
switch circuits. Escape returns to the grid.

Use the car button at the top right to switch between the Lamborghini Diablo
GT, Pontiac GTO, Hammerhead Trans-Am and Franknstein. The picker pauses the
race, as does hiding the tab. Choosing a different car returns you to the
grid and assigns the other models to the opponents. Each car and track
combination has its own best lap in the browser, or in memory if local
storage is unavailable.

## Sound

The browser synthesizes the countdown tones, engine, wind, tire squeal,
nitro, rail impacts, stunt sounds, lap cues and finish melody using Web Audio. Each car
has its own engine pitch range. Press M or click the speaker to mute or
unmute. The browser remembers your choice when local storage is available.

## Drift and boost

Start with an empty tank. Hold Shift and steer into a bend at speed.
The tail swings wider at higher speeds, and a stronger slide earns more
nitro. Watch the blue meter under the speedometer. Release Shift to regain
grip and hold Space on the exit. You can use any amount of charge.

A full tank lasts 2.5 seconds. The camera widens by up to 9° during the
burst and eases back when it ends. Boost stops when you brake or release
Space. If the tank empties, release Space before boosting again. Recovery
keeps your remaining charge. Restarting or switching cars empties the tank.

## Jumps and pickups

Hold W or ↑ from the grid to hit the first ramp on any track. Approach
the red ramps from the low end in the direction of the white arrows. The
orange arrows on the map mark their locations. Stay beside a ramp to skip
it, or use A/D or ←/→ in the air to make a small landing correction. The
camera follows the jump and the HUD shows your time in the air.

| Circuit | Ramps | Ground pickups | Air pickups |
| --- | ---: | ---: | ---: |
| Palm Bay | 4 | 11 | 4 |
| Red Mesa | 5 | 15 | 5 |
| Frost Ridge | 4 | 12 | 4 |

Each blue lightning bolt adds up to 35% of a full tank. Aim through both
the approach and airborne pickups for 70%. Boost uses charge while the
wheels have grip and resumes on landing if Space is still held. Pickups
refresh on each new lap. AI drivers use their own set. Recovering with R
preserves your current charge and the pickups you've already collected.

## Air stunts

Tap **Q** for a barrel roll or **E** for a flat spin when the prompt appears
near a ramp. The highlighted key shows which trick will start at takeoff.
You can also hold the key on approach or press it in the air. Steering at the
start of a trick sets its direction. The camera stays aimed down the road.

Each full 360° turn earns **30% nitro on landing**, up to a full tank.
Collect both bolts and land a trick on the opening jump to fill an empty
tank. For a double, try Red Mesa. Hold W and Q from the grid, then tap E
during the roll. A second turn needs enough airtime to land upright.
The HUD shows the charge that actually fit in the tank. Recovery cancels
any stunts you haven't landed yet. Opponents use the same rules.

## Run locally

Use a WebGL 2 browser. For development, install the dependencies and start Vite
from the repository root.

```sh
npm install && npm run dev
```

Open the local URL printed by Vite. For a portable copy, run `npm run build`.
Open `dist/index.html` for Racing or `dist/freestyle.html` for Freestyle.
Each page embeds its own assets. Keep the files together to switch modes.
Run `npm test` for the handling, rail,
camera, drift, nitro, jump, stunt, pickup, countdown, checkpoint, race timing and AI checks.

## Scene

- `src/main.js` connects the canvas, physics loop, scene, and controls.
- `src/input.js` tracks held driving keys and releases them when focus changes.
- `src/vehicle.js` runs Cannon-es RaycastVehicle at 120 Hz. It controls wheel
  forces, speed-sensitive steering, damping and grip, then interpolates the
  chassis and wheel transforms for rendering.
- `src/car-spec.js` defines the chassis and wheel dimensions in metres.
- `src/car-model.js` rigs the four GLBs and reduces triangle counts for rivals.
- `src/field.js` starts all four cars, advances them in sync and tracks places.
- `src/opponents.js` computes steering and pedal inputs from the upcoming
  road, nearby traffic and each driver's distance from the player.
- `src/contacts.js` resolves hits between cars using their oriented footprints.
- `src/race.js` manages the countdown, ordered gate crossings and lap splits.
- `src/audio.js` synthesizes the driving sounds and race cues.
- `src/skids.js` draws the rear tire marks during drifts.
- `src/track.js` samples each closed Catmull–Rom spline roughly every two metres.
  The `palmBay`, `redMesa` and `frostRidge` arrays define the XZ control points.
- `src/track-preview.js` draws the picker illustrations and route outlines.
- `src/jumps.js` places ramps and pickups and handles takeoff, flight and landing.
- `src/stunts.js` times airborne turns and awards nitro when the car lands.
- `src/stunt-models.js` builds the decks and glowing nitro tokens in Three.js.
- `src/road.js` sweeps the road and guardrail profiles through those samples.
  The vehicle checks its footprint against the same edges at every physics tick.
- `src/environment.js` creates the renderer, skybox and lighting for each mode.
- `src/scene.js` assembles the racing scene and course-specific lighting.
- `src/main-freestyle.js` sets up the independent preview camera and
  `src/waterfront.js` adds the Palm Bay scenery.
- `src/scene-controls.js` binds time of day and fullscreen controls in both modes.
- `src/camera.js` smooths the chase position and look-at point independently
  using time-based lerps. It handles rail clearance and responsive framing.
- `src/ground.js`, `src/skybox.js`, `src/backdrop.js` and `src/landscape.js`
  build the road textures, sky, city, desert and alpine scenery.
- `src/ui.js` manages the HTML overlay.

One world unit equals one metre. The road lies at Y = 0. The starting
grid faces negative Z, with the player's car 17 metres behind the stripe.
