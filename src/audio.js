// The engine, tires and air share a small set of continuous Web Audio voices.
// Only short race cues and impacts need new sources during play.
const engines = {
  diablo: [47, 302],
  gto: [32, 192],
  hammerhead: [39, 241],
  franknstein: [53, 326],
};

function createMixer(ctx) {
  const master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  const cues = new Set();
  let engine = engines.diablo;
  let lastHit = -1;
  let airborne = false;

  function voice(source, filter) {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    if (filter) source.connect(filter).connect(gain);
    else source.connect(gain);
    gain.connect(master);
    source.start();
    return {
      set(frequency, volume) {
        const now = ctx.currentTime;
        (filter || source).frequency.setTargetAtTime(frequency, now, 0.045);
        gain.gain.setTargetAtTime(volume, now, 0.035);
      },
      fade() { gain.gain.setTargetAtTime(0, ctx.currentTime, 0.04); },
    };
  }

  function motor(harmonics) {
    const node = ctx.createOscillator();
    node.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics)));
    return voice(node);
  }
  const exhaust = motor([0, 1, 0.3, 0.55, 0.14, 0.19, 0.05, 0.1]);
  const rumble = motor([0, 0.65, 0.12, 0.33, 0.24, 0.09]);
  const hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  function noise(q) {
    const source = ctx.createBufferSource();
    source.buffer = hiss;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    return voice(source, filter);
  }
  const air = noise(0.7);
  const tires = noise(9);
  const squeal = voice(ctx.createOscillator());
  const rush = noise(1.4);
  const loops = [exhaust, rumble, air, tires, squeal, rush];

  function tone(hz, duration, volume, delay = 0, endHz = hz) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const start = ctx.currentTime + delay;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz, start);
    osc.frequency.exponentialRampToValueAtTime(endHz, start + duration);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(volume, start + 0.009);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env).connect(master);
    cues.add(osc);
    osc.onended = () => cues.delete(osc);
    osc.start(start);
    osc.stop(start + duration);
  }

  function silence() {
    for (const loop of loops) loop.fade();
    for (const cue of cues) cue.stop();
    cues.clear();
  }

  return {
    silence,
    mute(value) { master.gain.setTargetAtTime(value ? 0 : 0.55, ctx.currentTime, 0.012); },
    start(id) {
      silence();
      lastHit = -1;
      airborne = false;
      engine = engines[id];
      exhaust.set(engine[0], 0.085);
      rumble.set(engine[0] * 0.5, 0.055);
    },
    signal(value) {
      if (value === 'GO!') {
        tone(1046, 0.5, 0.29);
        tone(1568, 0.37, 0.11);
      } else if (value) tone(523, 0.21, 0.26);
    },
    lap() {
      tone(659, 0.22, 0.14);
      tone(988, 0.32, 0.14, 0.105);
    },
    finish() {
      silence();
      [523, 659, 784, 1046, 1318].forEach((hz, i) => tone(hz, 0.56, 0.23, i * 0.13));
      tone(523, 1.3, 0.16, 0.52);
      tone(784, 1.1, 0.15, 0.52);
    },
    update(drive, input, pickup) {
      if (pickup > 0) {
        tone(880, 0.14, 0.19);
        tone(1320, 0.25, 0.16, 0.065);
      }
      if (drive.jump.airTime && !airborne) tone(200, 0.27, 0.085, 0, 660);
      airborne = drive.jump.airTime > 0;
      if (drive.jump.landing > 0.3) {
        tone(131, 0.22, 0.29, 0, 46);
        tone(65, 0.3, 0.19, 0.04, 35);
      }
      if (drive.stunts.result) {
        tone(659, 0.22, 0.14, 0.04);
        tone(988, 0.28, 0.16, 0.11);
        tone(1318, 0.35, 0.16, 0.18);
        if (drive.stunts.result.moves.length > 1) tone(1976, 0.4, 0.15, 0.25);
      }
      const speed = Math.abs(drive.speed);
      const throttle = (input.forward || input.reverse || drive.boosting) && !drive.braking;
      // Pitch falls at each upshift while the physics retains continuous drive.
      const rev = speed < 13 ? speed / 13 : 0.59 + 0.41 * ((speed - 13) % 12) / 12;
      const idle = engine[0] + 1.2 * Math.sin(ctx.currentTime * 11);
      const pitch = idle + (engine[1] - idle) * rev * (throttle ? 1 : 0.85);
      exhaust.set(pitch, throttle ? 0.2 : 0.065 + 0.04 * rev);
      rumble.set(pitch * 0.502, throttle ? 0.17 : 0.06);
      const sweep = Math.abs(Math.sin((drive.stunts.roll || drive.stunts.spin) * 0.5));
      air.set(420 + speed * 9 + 1800 * sweep, speed * (airborne ? 0.006 + sweep * 0.003 : 0.002));
      const slide = drive.drifting ? Math.min(1, Math.abs(drive.slipAngle) * 4) : 0;
      tires.set(1520 + speed * 8, slide * 0.53);
      squeal.set(670 + speed * 6 + Math.sin(ctx.currentTime * 35) * 22, slide * 0.039);
      rush.set(800 + speed * 28, drive.boosting ? 0.36 : 0);
      if (drive.impactSpeed > 4 && ctx.currentTime - lastHit > 0.23) {
        lastHit = ctx.currentTime;
        tone(156, 0.28, Math.min(0.45, drive.impactSpeed * 0.025), 0, 42);
        tone(812, 0.12, 0.085, 0, 221);
      }
    },
  };
}

export function createRaceAudio() {
  let context, mixer;
  let muted = false;
  let paused = false;
  let currentCar;
  try { muted = localStorage.getItem('apex-rush:muted') === 'true'; } catch { /* Session only. */ }

  // Create the context on a player gesture. Audio failure must never block play.
  function unlock() {
    if (muted || !window.AudioContext) return;
    try {
      if (!context) {
        context = new AudioContext();
        mixer = createMixer(context);
      }
      if (!paused && context.state !== 'running') context.resume().catch(() => {});
    } catch { mixer = null; }
  }

  return {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      try { localStorage.setItem('apex-rush:muted', String(muted)); } catch { /* Session only. */ }
      if (!muted) {
        const firstUse = !mixer;
        unlock();
        if (firstUse && currentCar) mixer?.start(currentCar);
      }
      mixer?.mute(muted);
    },
    pause(value) {
      paused = value;
      if (!context) return;
      if (paused) context.suspend().catch(() => {});
      else context.resume().catch(() => {});
    },
    start(id) {
      currentCar = id;
      unlock();
      mixer?.start(id);
    },
    stop() { currentCar = null; mixer?.silence(); },
    signal(value) { mixer?.signal(value); },
    update(drive, input, pickup) { mixer?.update(drive, input, pickup); },
    lap() { mixer?.lap(); },
    finish() { currentCar = null; mixer?.finish(); },
  };
}
