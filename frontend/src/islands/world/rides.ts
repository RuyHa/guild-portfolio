export type RideKind = "carousel" | "viking";
export const rides = {
  carousel: { x: -18, z: -8, seats: 6, radius: 5.8 },
  viking: { x: 16, z: -9, seats: 8, pivotHeight: 7, seatHeight: 1.8 },
} as const;
export function isRide(action: string): action is RideKind {
  return action === "carousel" || action === "viking";
}
const ease = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};
export function rideCycle(time: number) {
  const elapsed = ((time % 44) + 44) % 44;
  const progress = Math.max(0, Math.min(1, (elapsed - 8) / 28));
  const envelope = Math.sin(Math.PI * progress) ** 2;
  return {
    elapsed,
    canBoard: elapsed < 5,
    unloading: elapsed >= 36,
    // Two complete turns, with zero speed at both ends of the ride.
    rotation:
      Math.PI *
      4 *
      (progress - Math.sin(progress * Math.PI * 2) / (Math.PI * 2)),
    swing: Math.sin(progress * Math.PI * 6) * envelope * 0.95,
    progress,
    envelope,
  };
}
export function rideQueue(kind: RideKind, slot: number) {
  const r = rides[kind];
  const columns = kind === "carousel" ? 3 : 4;
  return {
    x: r.x + ((slot % columns) - (columns - 1) / 2) * 1.6,
    z:
      r.z +
      (kind === "carousel" ? 6.7 : 4.6) +
      Math.floor(slot / columns) * 1.25,
  };
}
export function rideSeatPose(kind: RideKind, slot: number, time: number) {
  const r = rides[kind],
    cycle = rideCycle(time);
  if (kind === "carousel") {
    const angle = (slot * Math.PI * 2) / r.seats + cycle.rotation;
    return {
      x: r.x + Math.cos(angle) * 3.7,
      z: r.z + Math.sin(angle) * 3.7,
      y:
        1.95 +
        Math.sin(cycle.progress * Math.PI * 8 + (slot * Math.PI) / 3) *
          cycle.envelope *
          0.22,
      tilt: 0,
      facing: -angle,
    };
  }
  const localX = ((slot % 4) - 1.5) * 1.8;
  const localY = rides.viking.seatHeight - rides.viking.pivotHeight;
  return {
    x: r.x + localX * Math.cos(cycle.swing) - localY * Math.sin(cycle.swing),
    z: r.z + (slot < 4 ? -0.7 : 0.7),
    y:
      rides.viking.pivotHeight +
      localX * Math.sin(cycle.swing) +
      localY * Math.cos(cycle.swing),
    tilt: cycle.swing,
    facing: slot < 4 ? Math.PI : 0,
  };
}
export function passengerPose(
  kind: RideKind,
  slot: number,
  time: number,
  boardedAt: number,
) {
  const seat = rideSeatPose(kind, slot, time),
    queue = rideQueue(kind, slot);
  const cycle = rideCycle(time);
  const blend = cycle.unloading
    ? 1 - ease((cycle.elapsed - 36) / 3)
    : ease((time - boardedAt) / 2.4);
  return {
    x: queue.x + (seat.x - queue.x) * blend,
    z: queue.z + (seat.z - queue.z) * blend,
    y: seat.y * blend + Math.sin(Math.PI * blend) * 1.1,
    tilt: seat.tilt * blend,
    facing: seat.facing,
  };
}
export function rideBlocks(p: { x: number; z: number }, clearance: number) {
  return (
    Math.hypot(p.x - rides.carousel.x, p.z - rides.carousel.z) <
      rides.carousel.radius + clearance ||
    (Math.abs(p.x - rides.viking.x) < 10 + clearance &&
      Math.abs(p.z - rides.viking.z) < 3.3 + clearance)
  );
}
