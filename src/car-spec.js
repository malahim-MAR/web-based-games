// Dimensions in metres, measured from the supplied Diablo with the origin
// midway between axles. Local -Z is forward and -X is the driver's left.
export const chassis = {
  mass: 1200, rideHeight: 0.36, width: 1.93, height: 0.60, length: 4.35,
  // Planar clearance for the bumpers and mirrors, including a small margin.
  front: 2.35, rear: 2.18, mirrorWidth: 2.18,
};

export const wheels = [
  { name: 'Front_L', x: -0.811, z: -1.332, radius: 0.316 },
  { name: 'Front_R', x:  0.811, z: -1.332, radius: 0.316 },
  { name: 'Rear_L',  x: -0.837, z:  1.332, radius: 0.332 },
  { name: 'Rear_R',  x:  0.837, z:  1.332, radius: 0.332 },
];
