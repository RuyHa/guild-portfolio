import { test } from "node:test";
import assert from "node:assert/strict";
import {
  rides,
  rideCycle,
  rideSeatPose,
  rideQueue,
  passengerPose,
} from "../src/islands/world/rides.ts";
import {
  activitySites,
  createWorld,
  stepWorld,
  walkable,
} from "../src/islands/world/simulation.ts";

test("rides stop at the platform, have distinct seats and keep riders above ground through a full cycle", () => {
  for (const t of [0, 4, 7, 36, 39, 43, 44]) {
    assert.ok(Math.abs(rideCycle(t).swing) < 1e-8);
    assert.ok(Math.abs(Math.sin(rideCycle(t).rotation)) < 1e-8);
  }
  assert.equal(rideCycle(4.9).canBoard, true);
  assert.equal(rideCycle(5).canBoard, false);
  assert.equal(rideCycle(20).canBoard, false);
  for (let t = 0; t < 88; t += 0.2) {
    const car = Array.from({ length: rides.carousel.seats }, (_, i) =>
      rideSeatPose("carousel", i, t),
    );
    assert.equal(new Set(car.map((p) => `${p.x},${p.z}`)).size, 6);
    for (const p of car) {
      assert.ok(p.y > 1.7);
      assert.ok(
        Math.abs(
          Math.hypot(p.x - rides.carousel.x, p.z - rides.carousel.z) - 3.7,
        ) < 1e-8,
      );
    }
    for (let i = 0; i < 8; i++) {
      const p = rideSeatPose("viking", i, t);
      assert.ok(p.y > 0.9, "seat went underground");
      assert.ok(
        Math.abs(
          Math.hypot(p.x - rides.viking.x, p.y - rides.viking.pivotHeight) -
            Math.hypot(
              ((i % 4) - 1.5) * 1.8,
              rides.viking.seatHeight - rides.viking.pivotHeight,
            ),
        ) < 1e-8,
        "rider detached from pivot",
      );
    }
  }
});

test("late arrivals wait for a stopped ride, board, ride, exit continuously and resume walking", () => {
  for (const kind of ["carousel", "viking"] as const) {
    const world = createWorld([{ id: kind, name: "탑승자", guild: "지존" }]);
    const a = world.agents[0],
      site = activitySites.find((s) => s.action === kind)!;
    world.time = 10;
    Object.assign(a, {
      x: site.x,
      z: site.z,
      site: site.id,
      action: "queue",
      nextAction: kind,
      path: [],
      destination: "광장",
    });
    for (let i = 0; i < 330; i++) stepWorld(world, 0.1);
    assert.equal(a.action, "queue");
    assert.ok(walkable(a));
    while (a.action === "queue") stepWorld(world, 0.02);
    assert.equal(a.action, kind);
    assert.ok(rideCycle(world.time).canBoard);
    const boarding = passengerPose(
      kind,
      site.rideSlot!,
      world.time,
      a.rideBoardedAt!,
    );
    assert.deepEqual(
      { x: boarding.x, z: boarding.z },
      rideQueue(kind, site.rideSlot!),
    );
    assert.ok(Math.abs(boarding.y) < 1e-8);
    let last = boarding,
      maxY = 0;
    while (world.time < 82.98) {
      stepWorld(world, 0.02);
      assert.equal(a.action, kind);
      const p = passengerPose(
        kind,
        site.rideSlot!,
        world.time,
        a.rideBoardedAt!,
      );
      assert.ok(
        Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) < 0.25,
        "rider teleported",
      );
      if (
        rideCycle(world.time).elapsed >= 8 &&
        rideCycle(world.time).elapsed < 36
      ) {
        const seat = rideSeatPose(kind, site.rideSlot!, world.time);
        assert.ok(Math.hypot(p.x - seat.x, p.y - seat.y, p.z - seat.z) < 1e-8);
        assert.equal(p.tilt, seat.tilt);
      }
      maxY = Math.max(maxY, p.y);
      last = p;
    }
    assert.ok(maxY > 1.7);
    assert.ok(last.y < 0.05);
    assert.ok(Math.hypot(last.x - site.x, last.z - site.z) < 0.05);
    const before = JSON.stringify(world);
    stepWorld(world, 0.1, true);
    assert.equal(JSON.stringify(world), before);
    while (world.time < 83.1) stepWorld(world, 0.02);
    assert.equal(a.action, "walk");
    assert.ok(a.path.length > 0);
    assert.equal(a.rideBoardedAt, undefined);
  }
});
