import { CatmullRomCurve3, Vector3 } from 'three';

// Metres in the XZ plane. Leave a straight on either side of the grid.
const palmBay = [
  [0, 0], [0, -38], [0, -75], [16, -147], [78, -197], [160, -205],
  [242, -175], [331, -178], [411, -222], [484, -211],
  [528, -158], [525, -85], [470, -28], [383, 5],
  [345, 66], [350, 146], [321, 215], [251, 243],
  [185, 218], [130, 160], [49, 137], [6, 87], [0, 45], [0, 22],
];

export function createTrack(layout = palmBay, width = 16) {
  const curve = new CatmullRomCurve3(layout.map(([x, z]) => new Vector3(x, 0, z)), true);
  curve.arcLengthDivisions = 4096;
  const length = curve.getLength();
  const count = Math.ceil(length / 2);
  const points = curve.getSpacedPoints(count);
  const halfWidth = width / 2;
  const wrap = i => (i + count) % count;
  const sections = points.slice(0, count).map(({ x, z }, i) => {
    const tangent = points[wrap(i + 1)].clone().sub(points[wrap(i - 1)]).normalize();
    // Track right is +X at the start. Each section is shared by two strips.
    const rx = -tangent.z;
    const rz = tangent.x;
    return {
      x, z, rx, rz,
      left: { x: x - halfWidth * rx, z: z - halfWidth * rz },
      right: { x: x + halfWidth * rx, z: z + halfWidth * rz },
    };
  });

  // Project onto a polyline, clamping to segment ends including the seam.
  // Corners of the chassis only need to search near its centre section.
  function project(point, edge, near) {
    const start = edge ? near - 3 : 0;
    const end = edge ? near + 3 : count - 1;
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
    // Blend normals so a sliding car doesn't catch on each new segment.
    const a = sections[index];
    const b = sections[wrap(index + 1)];
    const nx = a.rx + (b.rx - a.rx) * fraction;
    const nz = a.rz + (b.rz - a.rz) * fraction;
    const scale = 1 / Math.hypot(nx, nz);
    const offset = ((point.x - x) * nx + (point.z - z) * nz) * scale;
    return { index, fraction, x, z, rx: nx * scale, rz: nz * scale, offset };
  }

  // The first gate is the painted stripe, roughly eight metres ahead of spawn.
  const checkpoints = Array.from({ length: 12 }, (_, n) =>
    sections[(4 + Math.round(n * count / 12)) % count]);
  return { sections, length, halfWidth, project, checkpoints };
}
