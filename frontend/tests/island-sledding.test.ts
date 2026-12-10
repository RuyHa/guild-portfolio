import { test } from "node:test";
import assert from "node:assert/strict";
import {
  sledHill,
  sledPose,
  sledQueue,
  sledSurface,
  sledBlocks,
} from "../src/islands/world/sledding.ts";
import {
  createWorld,
  activitySites,
  stepWorld,
  walkable,
} from "../src/islands/world/simulation.ts";

test("sled passengers continuously climb, board, descend on the snow surface and return to their entrance", () => {
  for (let slot = 0; slot < 3; slot++) {
    const q = sledQueue(slot),
      stages = new Set<string>();
    let previous = sledPose(slot, 100, 100),
      peak = 0;
    assert.deepEqual({ x: previous.x, z: previous.z }, q);
    for (let elapsed = 0.02; elapsed <= 35.001; elapsed += 0.02) {
      const p = sledPose(slot, 100 + elapsed, 100);
      stages.add(p.stage);
      peak = Math.max(peak, p.y);
      assert.ok(
        Math.hypot(p.x - previous.x, p.y - previous.y, p.z - previous.z) < 0.14,
        `teleport at ${elapsed}`,
      );
      assert.ok(p.y >= sledSurface(p.z).y - 1e-8, "passenger below snow");
      if (p.stage === "slide") {
        assert.equal(p.x, sledHill.lanes[slot]);
        assert.ok(Math.abs(p.y - sledSurface(p.z).y - 0.34) < 1e-8);
        assert.ok(p.z >= previous.z && p.y <= previous.y + 1e-8);
        assert.ok(
          sledBlocks(p),
          "sliding lane should exclude ordinary walkers",
        );
      }
      previous = p;
    }
    assert.ok(peak > 7);
    assert.deepEqual([...stages].sort(), [
      "brake",
      "climb",
      "exit",
      "ready",
      "slide",
    ]);
    assert.deepEqual({ x: previous.x, z: previous.z }, q);
    assert.equal(previous.y, 0);
    assert.ok(walkable(q));
  }
});

test("a sled visitor completes their reserved lane, pauses in place and resumes normal village life", () => {
  const world = createWorld([
    { id: "sledder", name: "썰매손님", guild: "꿀떡" },
  ]);
  const a = world.agents[0],
    site = activitySites.find((s) => s.action === "sled")!;
  Object.assign(a, {
    x: site.x,
    z: site.z,
    site: site.id,
    action: "walk",
    nextAction: "sled",
    path: [],
    destination: "광장",
  });
  stepWorld(world, 0.1);
  assert.equal(a.action, "sled");
  const started = a.sledStartedAt!;
  for (let i = 0; i < 215; i++) stepWorld(world, 0.1);
  const p = sledPose(site.rideSlot!, world.time, started);
  assert.equal(p.stage, "slide");
  const frozen = JSON.stringify(world);
  for (let i = 0; i < 100; i++) stepWorld(world, 0.1, true);
  assert.equal(JSON.stringify(world), frozen);
  assert.deepEqual(sledPose(site.rideSlot!, world.time, started), p);
  while (world.time - started < 35.1) stepWorld(world, 0.1);
  assert.equal(a.action, "walk");
  assert.equal(a.sledStartedAt, undefined);
  assert.ok(a.path.length > 0);
  assert.ok(walkable(a));
});
