export const mineIsland = { x: 46, z: 18, radiusX: 11.5, radiusZ: 9.5 };
export const mineSlots = [-1.7, 1.7, -5.1, 5.1].map((x) => ({
  x: mineIsland.x + x,
  z: mineIsland.z + 0.6,
}));
export const miningLines = [
  "길드 컨텐츠를 열심히 하겠습니다.",
  "착한 길드원이 되겠습니다.",
  "통나무에 올라타지 않고 열심히 들겠습니다.",
] as const;
export function miningLine(time: number, slot = 0) {
  return miningLines[Math.floor((time + slot * 2) / 6) % miningLines.length];
}
export function miningPose(slot: number, time: number) {
  const base = mineSlots[slot % mineSlots.length];
  const cycle = (time + slot * 2.3) % 13;
  const stage =
    cycle < 6
      ? "strike"
      : cycle < 9
        ? "carry"
        : cycle < 10
          ? "unload"
          : "return";
  const travel =
    cycle < 6
      ? 0
      : cycle < 9
        ? (cycle - 6) / 3
        : cycle < 10
          ? 1
          : (13 - cycle) / 3;
  const swing = ((time + slot * 2.3) % 1.2) / 1.2;
  return {
    x: base.x,
    z: base.z + travel * 3.2,
    stage,
    facing: stage === "return" ? Math.PI : stage === "strike" ? Math.PI / 2 : 0,
    tilt: stage === "strike" ? Math.sin(swing * Math.PI * 2) * 0.1 : 0,
    pickAngle: -1.35 + Math.pow(Math.sin(swing * Math.PI), 3) * 2.2,
    impact: stage === "strike" && swing > 0.46 && swing < 0.63,
  };
}
