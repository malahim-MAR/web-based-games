// Dimensions in metres, measured from each GLB with the origin
// midway between axles. Local -Z is forward and -X is the driver's left.
export const chassis = {
  mass: 1200, rideHeight: 0.36, width: 1.93, height: 0.60, length: 4.35,
  // Planar clearance for the bumpers and mirrors, including a small margin.
  front: 2.35, rear: 2.18, mirrorWidth: 2.18,
};

function wheelSet(z, frontX, rearX, frontRadius, rearRadius) {
  return [
    { name: 'Front_L', x: -frontX, z: -z, radius: frontRadius },
    { name: 'Front_R', x:  frontX, z: -z, radius: frontRadius },
    { name: 'Rear_L',  x: -rearX, z, radius: rearRadius },
    { name: 'Rear_R',  x:  rearX, z, radius: rearRadius },
  ];
}

export const wheels = wheelSet(1.332, 0.811, 0.837, 0.316, 0.332);
export const cars = {
  diablo: {
    name: 'Diablo GT', make: '2000 Lamborghini', chassis, wheels,
    offsetY: 0.002, offsetZ: -0.027,
  },
  gto: {
    name: 'GTO', make: '1965 Pontiac',
    chassis: { ...chassis, front: 2.39, rear: 2.87, mirrorWidth: 1.94, width: 1.86, length: 5.18 },
    wheels: wheelSet(1.452, 0.752, 0.752, 0.321, 0.321),
    offsetY: 0.215, offsetZ: 0.006,
  },
  hammerhead: {
    name: 'Hammerhead', make: '2023 Horizon Motorsport Trans-Am',
    chassis: { ...chassis, front: 2.57, rear: 2.92, mirrorWidth: 2.50, width: 2.19, length: 5.4 },
    wheels: wheelSet(1.362, 0.917, 0.905, 0.328, 0.36),
    offsetY: 0.003, offsetZ: 0.167,
  },
  franknstein: {
    name: 'Franknstein', make: '2027 Frank Stephenson Design',
    chassis: { ...chassis, front: 2.76, rear: 2.68, mirrorWidth: 2.28, width: 2.21, length: 5.36 },
    wheels: wheelSet(1.48, 0.895, 0.941, 0.331, 0.376),
    scale: 1, offsetY: 0.001, offsetZ: -0.042,
  },
};
