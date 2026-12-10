import {
  mineIsland,
  miningLines,
  miningLine,
  miningPose,
} from "../src/islands/world/mining.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createWorld,
  stepWorld,
  walkable,
  route,
  centers,
  activitySites,
  activityPose,
  inPlaza,
  actionNames,
  setMiningWorkers,
  type Resident,
  type Action,
} from "../src/islands/world/simulation.ts";

const residents: Resident[] = Array.from({ length: 76 }, (_, i) => ({
  id: String(i),
  name: `주민${i}`,
  guild: i < 30 ? "지존" : i < 57 ? "좀쓴" : "꿀떡",
}));

test("residents keep moving and changing activities for ten simulated minutes without crossing buildings or shore", () => {
  const world = createWorld(residents);
  const actions = new Set<Action>();
  let crossGuild = 0;
  const visited = new Set<string>(),
    returned = new Set<string>();
  let conversations = 0,
    ballMotion = 0;
  for (let frame = 0; frame < 6000; frame++) {
    stepWorld(world, 0.1);
    const reserved = world.agents.map((a) => a.site).filter(Boolean);
    assert.equal(
      new Set(reserved).size,
      reserved.length,
      "activity seats double-booked",
    );
    for (const a of world.agents) {
      if (inPlaza(a)) visited.add(a.guild);
      if (a.visits > 0 && a.destination === a.guild && a.action !== "walk")
        returned.add(a.guild);
      assert.ok(
        walkable(a, 0.049),
        `${a.id} crossed an obstacle at ${a.x},${a.z}`,
      );
      actions.add(a.action);
      if (a.partner) {
        const partner = world.agents.find((p) => p.id === a.partner)!;
        assert.equal(partner.partner, a.id);
        assert.equal(partner.action, "chat");
        assert.ok(
          partner.guild === a.guild || (inPlaza(partner) && inPlaza(a)),
        );
        if (partner.guild !== a.guild) crossGuild++;
        conversations++;
      }
    }
    for (const b of Object.values(world.balls)) {
      assert.ok(Math.hypot(b.x + 6, b.z - 4) <= 3.6001);
      ballMotion += Math.abs(b.vx) + Math.abs(b.vz);
    }
  }
  assert.deepEqual(
    [...actions].sort(),
    Object.keys(actionNames)
      .filter((a) => a !== "mine")
      .sort(),
  );
  assert.equal(visited.size, 3);
  assert.equal(returned.size, 3);
  assert.ok(crossGuild > 0, "guilds never mingle");
  assert.ok(conversations > 100);
  assert.ok(ballMotion > 100);
  for (const a of world.agents) {
    assert.ok(a.distance > 20, `${a.name} stuck`);
    assert.ok(a.cycles >= 3, `${a.name} did not replan`);
  }
});

test("pause freezes time, positions, conversations, and balls; resuming continues", () => {
  const world = createWorld(residents);
  for (let i = 0; i < 200; i++) stepWorld(world, 0.05);
  const before = JSON.stringify(world);
  for (let i = 0; i < 50; i++) stepWorld(world, 0.05, true);
  assert.equal(JSON.stringify(world), before);
  stepWorld(world, 0.05);
  assert.notEqual(JSON.stringify(world), before);
});

test("pathfinding goes around the town hall rather than through it", () => {
  const c = centers.지존;
  const path = route({ x: c.x - 7, z: c.z - 8 }, { x: c.x + 7, z: c.z - 8 });
  assert.ok(path.length > 10);
  for (let i = 1; i < path.length; i++)
    for (let j = 0; j <= 10; j++) {
      const t = j / 10,
        p = {
          x: path[i - 1].x * (1 - t) + path[i].x * t,
          z: path[i - 1].z * (1 - t) + path[i].z * t,
        };
      assert.ok(walkable(p, 0.05));
    }
});

test("every home has a continuous safe route to every shared activity and back", () => {
  for (const c of Object.values(centers))
    for (const site of activitySites.filter((s) => s.area === "광장")) {
      const home = { x: c.x, z: c.z };
      for (const [from, to] of [
        [home, site],
        [site, home],
      ]) {
        const path = route(from, to);
        assert.ok(path.length > 0, site.id);
        assert.deepEqual(path.at(-1), { x: to.x, z: to.z });
        const points = [from, ...path];
        for (let i = 1; i < points.length; i++)
          for (let j = 0; j <= 10; j++) {
            const t = j / 10;
            assert.ok(
              walkable(
                {
                  x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
                  z: points[i - 1].z + (points[i].z - points[i - 1].z) * t,
                },
                0.049,
              ),
              site.id,
            );
          }
      }
    }
});

test("swing seats follow a fixed rope and seesaw seats move oppositely", () => {
  const swing = activitySites.find((s) => s.action === "swing")!;
  const seesaw = activitySites.filter((s) => s.action === "seesaw");
  for (let t = 0; t < 20; t += 0.1) {
    const p = activityPose(swing, t);
    assert.ok(Math.abs(Math.hypot(p.z - swing.z, p.y - 3.6) - 2.8) < 1e-8);
    const [a, b] = seesaw.map((s) => activityPose(s, t));
    assert.ok(Math.abs(a.y + b.y - 1.7) < 1e-8);
  }
});

test("only assigned residents mine, carry ore, cycle every line, and return on release", () => {
  const world = createWorld(residents),
    ids = residents.slice(0, 4).map((r) => r.id);
  setMiningWorkers(world, ids);
  const stages = new Set<string>(),
    lines = new Set<string>();
  for (let i = 0; i < 1800; i++) {
    stepWorld(world, 0.1);
    for (const a of world.agents.filter((a) => a.action === "mine")) {
      assert.ok(Math.abs(a.x - mineIsland.x) < mineIsland.radiusX);
      assert.ok(Math.abs(a.z - mineIsland.z) < mineIsland.radiusZ);
      assert.ok(walkable(a, 0.05));
      stages.add(miningPose(a.mineSlot!, world.time).stage);
      lines.add(miningLine(world.time, a.mineSlot));
    }
  }
  assert.equal(world.agents.filter((a) => a.action === "mine").length, 4);
  assert.deepEqual([...stages].sort(), ["carry", "return", "strike", "unload"]);
  assert.deepEqual([...lines].sort(), [...miningLines].sort());
  const before = JSON.stringify(world);
  stepWorld(world, 0.1, true);
  assert.equal(JSON.stringify(world), before);
  setMiningWorkers(world, []);
  for (const a of world.agents.filter((a) => ids.includes(a.id))) {
    assert.equal(a.action, "walk");
    assert.ok(a.path.length > 0);
  }
  for (let i = 0; i < 600; i++) {
    stepWorld(world, 0.1);
    for (const a of world.agents.filter((a) => ids.includes(a.id)))
      assert.ok(walkable(a, 0.049));
  }
});
