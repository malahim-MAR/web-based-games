// Intersect the swept car centre with a finite gate across the road.
// The forward tangent is (rz, -rx). Returning the fraction of the physics
// tick lets adjoining laps share the exact instant of a stripe crossing.
function crossing(from, to, gate, halfWidth) {
  const { x, z, rx, rz } = gate;
  const start = (from.x - x) * rz - (from.z - z) * rx;
  const end = (to.x - x) * rz - (to.z - z) * rx;
  if (start >= 0 || end < 0) return null;
  const t = -start / (end - start);
  const dx = from.x + t * (to.x - from.x) - x;
  const dz = from.z + t * (to.z - from.z) - z;
  return Math.abs(dx * rx + dz * rz) <= halfWidth ? t : null;
}

export function createRace({ checkpoints, halfWidth }, best = null) {
  const totalLaps = 3;
  const laps = [];
  let phase = 'grid';
  let remaining = 0;
  let last = -1;
  let elapsed = 0;
  let lapStartMs = 0;
  const next = () => (last + 1) % checkpoints.length;

  function start() {
    if (phase !== 'grid') return;
    phase = 'countdown';
    remaining = 3;
  }

  // Only the part of the frame after GO may reach the physics accumulator.
  function drivingTime(seconds) {
    if (phase === 'countdown') {
      remaining -= seconds;
      if (remaining > 1e-9) return 0;
      phase = 'racing';
      return Math.max(0, -remaining);
    }
    return phase === 'racing' ? seconds : 0;
  }

  function step(from, to, seconds) {
    if (phase !== 'racing') return;
    elapsed += seconds;
    const index = next();
    const fraction = crossing(from, to, checkpoints[index], halfWidth);
    if (fraction === null) return;
    // The first crossing arms the course. Reaction time and the short run
    // from the grid to the stripe already belong to lap one.
    const completesLap = index === 0 && last >= 0;
    last = index;
    if (!completesLap) return;
    // Round each stripe timestamp once. Adjacent laps share that millisecond,
    // so the displayed splits always add up to the displayed total.
    const finishMs = Math.round((elapsed - seconds * (1 - fraction)) * 1000);
    const time = (finishMs - lapStartMs) / 1000;
    laps.push(time);
    best = best === null ? time : Math.min(time, best);
    if (laps.length === totalLaps) {
      elapsed = finishMs / 1000;
      phase = 'finished';
    } else lapStartMs = finishMs;
  }

  return {
    start, drivingTime, step, totalLaps,
    get phase() { return phase; },
    get signal() {
      if (phase === 'countdown') return String(Math.ceil(remaining - 1e-9));
      return phase === 'racing' && elapsed < 0.85 ? 'GO!' : '';
    },
    get lap() { return Math.min(laps.length + 1, totalLaps); },
    get lapTime() { return (Math.round(elapsed * 1000) - lapStartMs) / 1000; },
    get bestLap() { return best; },
    get lapTimes() { return laps.slice(); },
    get raceBest() { return laps.length ? Math.min(...laps) : null; },
    get totalTime() { return elapsed; },
    get checkpoint() { return Math.max(0, last); },
    get recovery() { return checkpoints[last]; },
    get nextGate() { return checkpoints[next()]; },
    get running() { return phase === 'racing'; },
    get finished() { return phase === 'finished'; },
  };
}

export function formatTime(seconds) {
  if (seconds === null) return '--:--.---';
  const ms = Math.round(seconds * 1000);
  return String(Math.floor(ms / 60000)).padStart(2, '0') + ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' +
    String(ms % 1000).padStart(3, '0');
}
