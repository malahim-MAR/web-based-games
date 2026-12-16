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
  let last = -1;
  let elapsed = 0;
  let lapStart = 0;
  const next = () => (last + 1) % checkpoints.length;

  function step(from, to, seconds) {
    if (laps.length === totalLaps) return;
    const index = next();
    const fraction = crossing(from, to, checkpoints[index], halfWidth);
    if (last < 0) {
      if (fraction === null) return;
      last = 0;
      elapsed = seconds * (1 - fraction);
      return;
    }
    elapsed += seconds;
    if (fraction === null) return;
    last = index;
    if (index !== 0) return;
    const finish = elapsed - seconds * (1 - fraction);
    const time = finish - lapStart;
    laps.push(time);
    best = best === null ? time : Math.min(time, best);
    if (laps.length === totalLaps) elapsed = finish;
    else lapStart = finish;
  }

  return {
    step, totalLaps,
    get lap() { return Math.min(laps.length + 1, totalLaps); },
    get lapTime() { return elapsed - lapStart; },
    get bestLap() { return best; },
    get totalTime() { return elapsed; },
    get checkpoint() { return Math.max(0, last); },
    get recovery() { return checkpoints[last]; },
    get nextGate() { return checkpoints[next()]; },
    get running() { return last >= 0 && laps.length < totalLaps; },
    get finished() { return laps.length === totalLaps; },
  };
}

export function formatTime(seconds) {
  if (seconds === null) return '--:--.---';
  const ms = Math.round(seconds * 1000);
  return String(Math.floor(ms / 60000)).padStart(2, '0') + ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' +
    String(ms % 1000).padStart(3, '0');
}
