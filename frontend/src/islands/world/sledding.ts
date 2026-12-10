export const sledHill = {
  x: 0,
  z: -26,
  radiusX: 12,
  radiusZ: 18,
  topZ: -36,
  bottomZ: -19,
  height: 7,
  lanes: [-3.5, 0, 3.5],
  stairX: 8.3,
  duration: 35,
} as const;
const ease = (t: number) => {
  const v = Math.max(0, Math.min(1, t));
  return v * v * (3 - 2 * v);
};
export function sledSurface(z: number) {
  const u = Math.max(
    0,
    Math.min(1, (z - sledHill.topZ) / (sledHill.bottomZ - sledHill.topZ)),
  );
  return {
    y: sledHill.height * (1 - ease(u)),
    pitch: Math.atan(
      (sledHill.height * 6 * u * (1 - u)) / (sledHill.bottomZ - sledHill.topZ),
    ),
  };
}
export function sledQueue(slot: number) {
  return { x: sledHill.stairX, z: -16 + slot * 0.8 };
}
export function inSledPark(p: { x: number; z: number }) {
  return (
    (p.x / sledHill.radiusX) ** 2 +
      ((p.z - sledHill.z) / sledHill.radiusZ) ** 2 <
    1
  );
}
export function sledBlocks(p: { x: number; z: number }, clearance = 0) {
  return (
    Math.hypot(p.x + 8, p.z + 22) < 1.9 + clearance ||
    (Math.abs(p.x) < 6.2 + clearance &&
      p.z > -40 - clearance &&
      p.z < -14.2 + clearance) ||
    (Math.abs(p.x - sledHill.stairX) < 1.1 + clearance &&
      p.z > -39 &&
      p.z < -17 - clearance)
  );
}
export type SledStage = "climb" | "ready" | "slide" | "brake" | "exit";
export const sledStageNames: Record<SledStage, string> = {
  climb: "썰매 끌고 올라가는 중",
  ready: "썰매 출발 준비",
  slide: "눈썰매 타는 중",
  brake: "썰매 멈추는 중",
  exit: "썰매장에서 내려오는 중",
};
export function sledPose(slot: number, time: number, startedAt: number) {
  const t = Math.max(0, Math.min(sledHill.duration, time - startedAt));
  const q = sledQueue(slot),
    lane = sledHill.lanes[slot % 3];
  let x: number = q.x,
    z: number = q.z,
    seat = 0,
    stage: SledStage = "climb",
    facing = Math.PI;
  if (t < 13) {
    z = q.z + (-37 - q.z) * ease(t / 13);
  } else if (t < 17) {
    x = q.x + (lane - q.x) * ease((t - 13) / 4);
    z = -37;
    stage = "ready";
    facing = -Math.PI / 2;
  } else if (t < 18) {
    x = lane;
    z = -37 + ease(t - 17);
    seat = 0.34 * ease(t - 17);
    stage = "ready";
    facing = 0;
  } else if (t < 25) {
    x = lane;
    z = sledHill.topZ + (sledHill.bottomZ - sledHill.topZ) * ease((t - 18) / 7);
    seat = 0.34;
    stage = "slide";
    facing = 0;
  } else if (t < 28) {
    x = lane;
    z = sledHill.bottomZ + (-14.8 - sledHill.bottomZ) * ease((t - 25) / 3);
    seat = 0.34;
    stage = "brake";
    facing = 0;
  } else if (t < 29) {
    x = lane;
    z = -14.8;
    seat = 0.34 * (1 - ease(t - 28));
    stage = "exit";
    facing = 0;
  } else if (t < 33) {
    x = lane + (q.x - lane) * ease((t - 29) / 4);
    z = -14.8;
    stage = "exit";
    facing = Math.PI / 2;
  } else {
    x = q.x;
    z = -14.8 + (q.z + 14.8) * ease((t - 33) / 2);
    stage = "exit";
    facing = Math.PI;
  }
  const surface = sledSurface(z);
  return {
    x,
    z,
    y: surface.y + seat,
    surfaceY: surface.y,
    tilt: 0,
    pitch: surface.pitch,
    facing,
    stage,
    seated: t >= 17 && t < 29,
  };
}
