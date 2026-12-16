# Apex Rush

Stage 5 adds a third-person chase camera to the Lamborghini Diablo GT on
the Palm Bay circuit.
The 1.67 km closed loop is 16 m wide, with a checkered stripe, striped
curbs, direction signs and continuous guardrails. Four wheel raycasts
support the chassis.

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate, or brake when reversing |
| S / ↓ | Brake, then hold to reverse |
| A / ← and D / → | Steer left and right |
| R | Reset to the starting position |

Follow the map clockwise. Turn right at the first set of chevrons, or run
wide to test the outside rail. Glancing hits let you slide along the edge.
Sharper hits cost more speed. The camera follows the car's heading, keeping
the horizon level as the suspension moves. It stays behind the car in
reverse and rises if a rail crowds the view. Select day, sunset, or night
to check the lighting. The upper-right control expands the view.

This is free driving. R returns the car and camera to the starting grid.
Checkpoints and lap timing come in step 6.

## Run locally

Use a WebGL 2 browser. For development, install the dependencies and start Vite
from the repository root.

```sh
npm install && npm run dev
```

Open the local URL printed by Vite. For a portable copy, run `npm run build`
and open `dist/index.html` in a browser. The build embeds the scripts, fonts,
styles and `assets/2000_lamborghini_diablo_gt.glb`. The other two GLBs stay
out of the bundle. Run `npm test` for the suspension, rail, camera and full-loop checks.

## Scene

- `src/main.js` connects the canvas, physics loop, scene, and controls.
- `src/input.js` tracks held driving keys and releases them when focus changes.
- `src/vehicle.js` runs Cannon-es RaycastVehicle at 120 Hz. It controls wheel
  forces, speed-sensitive steering, damping and grip, then interpolates the
  chassis and wheel transforms for rendering.
- `src/car-spec.js` defines the chassis and wheel dimensions in metres.
- `src/car-model.js` loads the Diablo GLB, aligns its hubs with the suspension
  and animates its wheels, brake calipers and lights.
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
position is the origin and the initial heading is negative Z.
