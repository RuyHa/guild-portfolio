// Shared footprints keep winter decorations out of residents' walking paths.
export const plazaSnowmen = [
  { x: -8, z: 18, r: 1.35 },
  { x: 20, z: 5, r: 1.35 },
];
export const villageSnowman = { x: -6, z: -2, r: 1.2 };

export function sleighPose(time: number) {
  const a = (time * Math.PI * 2) / 76 + Math.PI * 0.8;
  return {
    x: Math.cos(a) * 30,
    y: 18.5 + Math.sin(a * 2) * 1.5,
    z: Math.sin(a) * 23,
    heading: -Math.atan2(23 * Math.cos(a), -30 * Math.sin(a)),
    bank: Math.sin(a) * 0.07,
  };
}
