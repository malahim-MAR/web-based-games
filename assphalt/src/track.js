import { CatmullRomCurve3, Vector3 } from 'three';
import { addJumps } from './jumps.js';

// Metres in the XZ plane. Leave a straight on either side of the grid.
const palmBay = [
  [0, 0], [0, -38], [0, -75], [16, -147], [78, -197], [160, -205],
  [242, -175], [331, -178], [411, -222], [484, -211],
  [528, -158], [525, -85], [470, -28], [383, 5],
  [345, 66], [350, 146], [321, 215], [251, 243],
  [185, 218], [130, 160], [49, 137], [6, 87], [0, 45], [0, 22],
];

const redMesa = [
  [0, 0], [0, -65], [0, -135], [-6, -215], [-48, -294], [-132, -337],
  [-226, -329], [-312, -273], [-394, -214], [-488, -204], [-599, -222],
  [-686, -204], [-744, -134], [-752, -35], [-710, 55], [-626, 101],
  [-510, 112], [-401, 152], [-324, 231], [-231, 278], [-130, 263],
  [-54, 202], [-11, 124], [0, 55], [0, 24],
];

const frostRidge = [
  [0, 0], [0, -34], [1, -72], [22, -126], [73, -153], [131, -138],
  [184, -99], [238, -94], [279, -134], [305, -192], [355, -216],
  [407, -202], [441, -153], [433, -97], [388, -52], [365, -4],
  [377, 53], [404, 116], [391, 171], [343, 198], [285, 184],
  [229, 133], [168, 116], [100, 136], [42, 126], [7, 82], [0, 43], [0, 20],
];

// Preview paths, checkpoints, scenery and driving all use the same samples.
export function createCircuits() {
  return [
    { id: 'palm-bay', name: 'Palm Bay', light: 'sunset', ...createTrack(palmBay) },
    { id: 'red-mesa', name: 'Red Mesa', light: 'day', paceBonus: 2.5, ...createTrack(redMesa) },
    { id: 'frost-ridge', name: 'Frost Ridge', light: 'day', ...createTrack(frostRidge) },
  ].map(addJumps);
}

export function createTrack(layout = palmBay, width = 16) {
  const curve = new CatmullRomCurve3(layout.map(([x, z]) => new Vector3(x, 0, z)), true);
  curve.arcLengthDivisions = 4096;
  const length = curve.getLength();
  const count = Math.ceil(length / 2);
  const spacing = length / count;
  const points = curve.getSpacedPoints(count);
  const halfWidth = width / 2;
  const wrap = i => (i + count) % count;
  const sections = points.slice(0, count).map(({ x, z }, i) => {
    const tangent = points[wrap(i + 1)].clone().sub(points[wrap(i - 1)]).normalize();
    // Track right is +X at the start. Each section is shared by two strips.
    const rx = -tangent.z;
    const rz = tangent.x;
    return {
      x, z, rx, rz, distance: i * spacing,
      left: { x: x - halfWidth * rx, z: z - halfWidth * rz },
      right: { x: x + halfWidth * rx, z: z + halfWidth * rz },
    };
  });

  // Project onto a polyline, clamping to segment ends including the seam.
  // Corners of the chassis only need to search near its centre section.
  function project(point, edge, near) {
    const start = near === undefined ? 0 : near - 3;
    const end = near === undefined ? count - 1 : near + 3;
    let best = Infinity;
    let index, fraction, x, z;
    for (let i = start; i <= end; i++) {
      const a = sections[wrap(i)];
      const b = sections[wrap(i + 1)];
      const from = edge ? a[edge] : a;
      const to = edge ? b[edge] : b;
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const dot = (point.x - from.x) * dx + (point.z - from.z) * dz;
      const t = Math.max(0, Math.min(1, dot / (dx * dx + dz * dz)));
      const px = from.x + t * dx;
      const pz = from.z + t * dz;
      const distanceSq = (px - point.x) ** 2 + (pz - point.z) ** 2;
      if (distanceSq < best) {
        index = wrap(i);
        fraction = t;
        x = px;
        z = pz;
        best = distanceSq;
      }
    }
    // A car typically moves less than 0.6 m per tick. Fall back to a full
    // search after a reset or any displacement beyond the local window.
    if (!edge && near !== undefined && (index === wrap(start) || index === wrap(end))) {
      return project(point);
    }
    // Blend normals so a sliding car doesn't catch on each new segment.
    const a = sections[index];
    const b = sections[wrap(index + 1)];
    const nx = a.rx + (b.rx - a.rx) * fraction;
    const nz = a.rz + (b.rz - a.rz) * fraction;
    const scale = 1 / Math.hypot(nx, nz);
    const offset = ((point.x - x) * nx + (point.z - z) * nz) * scale;
    const distance = (index + fraction) * spacing;
    return { index, fraction, distance, x, z, rx: nx * scale, rz: nz * scale, offset };
  }

  // The first gate is the painted stripe, roughly eight metres ahead of spawn.
  const checkpoints = Array.from({ length: 12 }, (_, n) =>
    sections[(4 + Math.round(n * count / 12)) % count]);
  return { sections, length, spacing, halfWidth, project, checkpoints };
}
