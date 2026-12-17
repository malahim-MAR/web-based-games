# Apex Rush

Stage 9 is a three-lap arcade race against three AI drivers at Palm Bay.
Choose from four cars and drift to earn nitro.
The 1.67 km closed loop is 16 m wide, with a checkered stripe, striped
curbs, direction signs and continuous guardrails. Four wheel raycasts
support the chassis.

| Key | Action |
| --- | --- |
| Enter | Start the countdown from the grid |
| W / ↑ | Accelerate, or brake when reversing |
| S / ↓ | Brake, then hold to reverse |
| A / ← and D / → | Steer left and right |
| Shift + steering | Drift at speed to charge nitro |
| Space | Hold to boost, release to save charge |
| R | Recover at the last validated checkpoint |
| M | Toggle sound |

Follow the map clockwise. Turn right at the first set of chevrons, or run
wide to test the outside rail. Glancing hits let you slide along the edge.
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
fastest lap of this race and all three lap times. Select **Race again** for a fresh countdown,
**Choose car** to open the garage, or press Escape to return to the grid.

Use the car button at the top right to switch between the Lamborghini Diablo
GT, Pontiac GTO, Hammerhead Trans-Am and Franknstein. The picker pauses the
race, as does hiding the tab. Choosing a different car returns you to the
grid and assigns the other models to the opponents. Each car has a separate
best lap stored in the browser, or in memory if local storage is unavailable.

## Sound

The browser synthesizes the countdown tones, engine, wind, tire squeal,
nitro, rail impacts, lap cues and finish melody using Web Audio. Each car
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

## Run locally

Use a WebGL 2 browser. For development, install the dependencies and start Vite
from the repository root.

```sh
npm install && npm run dev
```

Open the local URL printed by Vite. For a portable copy, run `npm run build`
and open `dist/index.html` in a browser. The build embeds the scripts, fonts,
styles and all four car GLBs. Run `npm test` for the handling, rail,
camera, drift, nitro, countdown, checkpoint, race timing and AI checks.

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
- `src/track.js` samples a closed Catmull–Rom spline roughly every two metres.
  Edit the XZ control points in `palmBay` to change the layout.
- `src/road.js` sweeps the road and guardrail profiles through those samples.
  The vehicle checks its footprint against the same edges at every physics tick.
- `src/scene.js` sets up the renderer and lighting presets.
- `src/camera.js` smooths the chase position and look-at point independently
  using time-based lerps. It handles rail clearance and responsive framing.
- `src/ground.js`, `src/skybox.js`, and `src/backdrop.js` build the environment.
- `src/ui.js` manages the HTML overlay.

One world unit equals one metre. The road lies at Y = 0. The starting
grid faces negative Z, with the player's car 17 metres behind the stripe.
