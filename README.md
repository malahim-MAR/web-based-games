# Apex Rush

The first stage is a static Three.js scene of the Palm Bay test grounds.
Select day, sunset, or night to check the lighting. The upper-right control
expands the view. Press Escape or use the same control to restore the overlay.

## Run locally

Use a WebGL 2 browser. For development, install the dependencies and start Vite
from the repository root.

```sh
npm install && npm run dev
```

Open the local URL printed by Vite. For a portable copy, run `npm run build`
and open `dist/index.html` in a browser. This file includes the scripts, fonts,
and styles. The scene generates its textures locally.

## Scene

- `src/main.js` connects the canvas, scene, and controls.
- `src/scene.js` sets up the renderer, lighting presets, and on-demand drawing.
- `src/camera.js` handles perspective and responsive framing.
- `src/ground.js`, `src/skybox.js`, and `src/backdrop.js` build the environment.
- `src/ui.js` manages the HTML overlay.

One world unit equals one metre. The ground is flat at Y = 0 and the camera
faces negative Z. All painted markings are part of the ground texture.
Vehicle physics and driving controls begin in stage 2.
