import { inSledPark, sledBlocks, sledHill, sledQueue } from "./sledding.ts";
import { plazaSnowmen, villageSnowman } from "./winter.ts";
import { mineIsland, miningPose } from "./mining.ts";
import {
  isRide,
  rides,
  rideQueue,
  rideSeatPose,
  rideCycle,
  rideBlocks,
} from "./rides.ts";
import type { Guild } from "../../lib/domain.ts";
export type Vec = { x: number; z: number };
export type Resident = { id: string; name: string; guild: Guild };
export type Action =
  | "sled"
  | "carousel"
  | "viking"
  | "queue"
  | "mine"
  | "walk"
  | "chat"
  | "dance"
  | "rest"
  | "fish"
  | "play"
  | "swing"
  | "seesaw"
  | "camp"
  | "picnic"
  | "music"
  | "bubble"
  | "garden";
export const actionNames: Record<Action, string> = {
  sled: "눈썰매 타는 중",
  carousel: "회전목마 타는 중",
  viking: "바이킹 타는 중",
  queue: "탑승 기다리는 중",
  mine: "광석 캐는 중",
  swing: "그네 타는 중",
  seesaw: "시소 타는 중",
  camp: "마시멜로 굽는 중",
  picnic: "피크닉 중",
  music: "연주 중",
  bubble: "비눗방울 놀이",
  garden: "꽃에 물 주는 중",
  walk: "산책 중",
  chat: "이야기 중",
  dance: "춤추는 중",
  rest: "쉬는 중",
  fish: "낚시 중",
  play: "공놀이 중",
};
export const centers: Record<Guild, Vec> = {
  지존: { x: -43, z: -29 },
  좀쓴: { x: 43, z: -29 },
  꿀떡: { x: 0, z: 48 },
};
export const treeSites = Array.from({ length: 14 }, (_, i) => {
  const angle = (i * Math.PI * 2) / 14;
  return {
    x: Math.cos(angle) * 15.2,
    z: Math.sin(angle) * 10.7,
    size: 0.75 + (i % 3) * 0.13,
  };
}).filter((p) => !(p.z > 8 && Math.abs(p.x) < 6));
export const obstacles = [
  villageSnowman,
  { x: -9, z: -6, r: 2.7 },
  { x: 0, z: -8, r: 3.2 },
  { x: 9, z: -6, r: 2.7 },
  { x: -12, z: 2, r: 2.1 },
  { x: 12, z: 2, r: 2.1 },
  { x: 5, z: 5, r: 1.25 },
  ...treeSites.map((p) => ({ x: p.x, z: p.z, r: 0.5 * p.size })),
];
export const plazaIsland = { radiusX: 31, radiusZ: 25.8 };
export const plazaCenter = { x: 0, z: 0 };
export const bridges = [
  ...Object.entries(centers).map(([g, c]) => ({
    from: plazaCenter,
    to: { x: c.x + (g === "꿀떡" ? -7 : 0), z: c.z },
  })),
  { from: plazaCenter, to: mineIsland },
];
function segmentDistance(p: Vec, a: Vec, b: Vec) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)),
  );
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
}
export function inPlaza(p: Vec) {
  return (
    (p.x / plazaIsland.radiusX) ** 2 + (p.z / plazaIsland.radiusZ) ** 2 < 1
  );
}
export function walkable(p: Vec, clearance = 0.25) {
  const island = Object.values(centers).some(
    (c) => ((p.x - c.x) / 16.2) ** 2 + ((p.z - c.z) / 11.6) ** 2 < 1,
  );
  const land =
    inPlaza(p) ||
    inSledPark(p) ||
    ((p.x - mineIsland.x) / mineIsland.radiusX) ** 2 +
      ((p.z - mineIsland.z) / mineIsland.radiusZ) ** 2 <
      0.9 ||
    island ||
    bridges.some((b) => segmentDistance(p, b.from, b.to) < 2.1 - clearance);
  if (
    !land ||
    rideBlocks(p, clearance) ||
    sledBlocks(p, clearance) ||
    plazaSnowmen.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < o.r + clearance)
  )
    return false;
  if (
    Math.abs(p.x - mineIsland.x) < 5.5 &&
    p.z < mineIsland.z - 2 &&
    p.z > mineIsland.z - 8.5
  )
    return false;
  if (
    Math.hypot(p.x, p.z) < 2.5 + clearance ||
    Math.hypot(p.x - 8, p.z - 5) < 1.4 + clearance
  )
    return false;
  return Object.values(centers).every((c) =>
    obstacles.every(
      (o) => Math.hypot(p.x - c.x - o.x, p.z - c.z - o.z) > o.r + clearance,
    ),
  );
}
const step = 1.2;
const nodes: Vec[] = [];
const grid = new Map<string, number>();
for (let iz = -37; iz <= 51; iz++)
  for (let ix = -51; ix <= 51; ix++) {
    const p = { x: ix * step, z: iz * step };
    if (walkable(p)) {
      grid.set(`${ix},${iz}`, nodes.length);
      nodes.push(p);
    }
  }
function clearSegment(a: Vec, b: Vec) {
  const count = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.2);
  for (let i = 0; i <= count; i++) {
    const t = count ? i / count : 0;
    if (!walkable({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, 0.05))
      return false;
  }
  return true;
}
const adjacent = nodes.map((a) =>
  [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].flatMap(([x, z]) => {
    const i = grid.get(
      `${Math.round(a.x / step) + x},${Math.round(a.z / step) + z}`,
    );
    return i !== undefined && clearSegment(a, nodes[i]) ? [i] : [];
  }),
);
const connected = new Set<number>([
  nodes.findIndex((p) => Math.hypot(p.x + 4, p.z) < 1),
]);
const frontier = [...connected];
while (frontier.length) {
  for (const n of adjacent[frontier.pop()!])
    if (!connected.has(n)) {
      connected.add(n);
      frontier.push(n);
    }
}
function nearest(p: Vec) {
  const candidates = nodes
    .map((n, i) => ({ i, d: Math.hypot(n.x - p.x, n.z - p.z) }))
    .filter((n) => n.d < 4 && connected.has(n.i))
    .sort((a, b) => a.d - b.d);
  return candidates.find((n) => clearSegment(p, nodes[n.i]))?.i ?? -1;
}
export function route(from: Vec, to: Vec): Vec[] {
  const start = nearest(from),
    end = nearest(to);
  if (start < 0 || end < 0) return [];
  const open = new Set([start]),
    cost = new Map([[start, 0]]),
    previous = new Map<number, number>();
  while (open.size) {
    let current = -1,
      best = Infinity;
    for (const i of open) {
      const v =
        cost.get(i)! +
        Math.hypot(nodes[i].x - nodes[end].x, nodes[i].z - nodes[end].z);
      if (v < best) {
        best = v;
        current = i;
      }
    }
    if (current === end) {
      const path = [{ x: to.x, z: to.z }];
      path.unshift({ ...nodes[end] });
      while (previous.has(current)) {
        current = previous.get(current)!;
        path.unshift({ ...nodes[current] });
      }
      return path;
    }
    open.delete(current);
    for (const n of adjacent[current]) {
      const next = cost.get(current)! + step;
      if (next < (cost.get(n) ?? Infinity)) {
        cost.set(n, next);
        previous.set(n, current);
        open.add(n);
      }
    }
  }
  return [];
}
export type Agent = Resident &
  Vec & {
    mineSlot?: number;
    rideBoardedAt?: number;
    sledStartedAt?: number;
    site: string | null;
    destination: Guild | "광장";
    visits: number;
    action: Action;
    nextAction: Action;
    path: Vec[];
    remaining: number;
    facing: number;
    phase: number;
    cooldown: number;
    partner: string | null;
    cycles: number;
    distance: number;
  };
export type Ball = Vec & { vx: number; vz: number };
export type World = {
  agents: Agent[];
  balls: Record<Guild, Ball>;
  time: number;
  random: () => number;
};
export function randomSeed(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
export type ActivitySite = Vec & {
  id: string;
  action: Exclude<Action, "walk" | "chat" | "mine" | "queue">;
  rideSlot?: number;
  area: Guild | "광장";
  facing: number;
};
export const activitySites: ActivitySite[] = [];
function seats(action: ActivitySite["action"], points: Vec[], facing = 0) {
  points.forEach((p, i) =>
    activitySites.push({
      ...p,
      id: `광장-${action}-${i}`,
      action,
      area: "광장",
      facing,
    }),
  );
}
seats("swing", [
  { x: -15, z: 13 },
  { x: -11, z: 13 },
]);
seats("seesaw", [
  { x: 9.6, z: 13 },
  { x: 14.4, z: 13 },
]);
seats(
  "camp",
  [
    { x: 5.5, z: 5 },
    { x: 10.5, z: 5 },
    { x: 8, z: 7.5 },
  ],
  -Math.PI / 2,
);
seats("picnic", [
  { x: -11, z: 5 },
  { x: -8, z: 5 },
  { x: -11, z: 8 },
  { x: -8, z: 8 },
]);
seats("music", [
  { x: -3, z: -11 },
  { x: 0, z: -11 },
  { x: 3, z: -11 },
]);
seats("dance", [
  { x: -4, z: -7 },
  { x: 0, z: -6 },
  { x: 4, z: -7 },
]);
seats("bubble", [
  { x: -5, z: 11 },
  { x: 0, z: 12 },
  { x: 5, z: 11 },
]);
seats("garden", [
  { x: 25.5, z: 0 },
  { x: 26, z: 3 },
  { x: -25.5, z: 0 },
]);
seats("rest", [
  { x: -16, z: 7 },
  { x: 14, z: 8 },
]);
for (const kind of ["carousel", "viking"] as const)
  for (let slot = 0; slot < rides[kind].seats; slot++)
    activitySites.push({
      ...rideQueue(kind, slot),
      id: `광장-${kind}-${slot}`,
      action: kind,
      area: "광장",
      facing: Math.PI,
      rideSlot: slot,
    });
for (let slot = 0; slot < sledHill.lanes.length; slot++)
  activitySites.push({
    ...sledQueue(slot),
    id: `광장-sled-${slot}`,
    action: "sled",
    area: "광장",
    facing: Math.PI,
    rideSlot: slot,
  });
for (const guild of Object.keys(centers) as Guild[]) {
  const c = centers[guild];
  const local: Partial<Record<ActivitySite["action"], Vec[]>> = {
    fish: [
      { x: -3, z: 10.3 },
      { x: 0, z: 10.6 },
      { x: 3, z: 10.3 },
    ],
    play: [
      { x: -7, z: 3 },
      { x: -4, z: 4 },
      { x: -7, z: 6 },
    ],
    rest: [
      { x: -10, z: 0 },
      { x: 10, z: 0 },
    ],
    dance: [
      { x: 3, z: 5 },
      { x: 7, z: 5 },
    ],
  };
  for (const [action, points] of Object.entries(local))
    points.forEach((p, i) =>
      activitySites.push({
        x: c.x + p.x,
        z: c.z + p.z,
        id: `${guild}-${action}-${i}`,
        action: action as ActivitySite["action"],
        area: guild,
        facing: 0,
      }),
    );
}
export function activityPose(site: ActivitySite, time: number) {
  if (isRide(site.action))
    return rideSeatPose(site.action, site.rideSlot ?? 0, time);
  if (site.action === "swing") {
    const angle = Math.sin(time * 1.7 + site.x) * 0.55;
    return {
      x: site.x,
      z: site.z + Math.sin(angle) * 2.8,
      y: 3.6 - Math.cos(angle) * 2.8,
      tilt: angle,
    };
  }
  if (site.action === "seesaw") {
    const angle = Math.sin(time * 1.8) * 0.22;
    return {
      x: 12 + (site.x - 12) * Math.cos(angle),
      z: site.z,
      y: 0.85 + (site.x - 12) * Math.sin(angle),
      tilt: angle,
    };
  }
  return {
    x: site.x,
    z: site.z,
    y:
      site.action === "camp"
        ? 0.55
        : site.action === "rest"
          ? 0.65
          : site.action === "music"
            ? 0.16
            : site.action === "picnic"
              ? 0.05
              : 0,
    tilt: 0,
  };
}
function plan(world: World, a: Agent) {
  a.site = null;
  a.rideBoardedAt = undefined;
  a.sledStartedAt = undefined;
  a.partner = null;
  a.cycles++;
  // Return home between visits; all guilds share the same reservable plaza seats.
  const area =
    a.destination === "광장" && world.random() < 0.4 ? a.guild : "광장";
  const occupied = new Set(
    world.agents.filter((b) => b !== a).map((b) => b.site),
  );
  const available = activitySites.filter(
    (s) => s.area === area && !occupied.has(s.id),
  );
  const site = available[Math.floor(world.random() * available.length)];
  const fallback = nodes.filter(
    (p, i) =>
      connected.has(i) &&
      Math.hypot(p.x - centers[a.guild].x, p.z - centers[a.guild].z) < 8,
  );
  const goal = site ?? fallback[Math.floor(world.random() * fallback.length)];
  a.path = route(a, goal);
  a.site = site?.id ?? null;
  a.destination = site?.area ?? a.guild;
  a.nextAction = site?.action ?? "rest";
  a.action = "walk";
  a.remaining = 10 + world.random() * 12;
}
export function createWorld(residents: Resident[], seed = 42): World {
  const world: World = {
    agents: [],
    balls: {
      지존: { x: -6, z: 4, vx: 0.7, vz: 0.3 },
      좀쓴: { x: -6, z: 4, vx: -0.3, vz: 0.5 },
      꿀떡: { x: -6, z: 4, vx: 0.5, vz: -0.4 },
    },
    time: 0,
    random: randomSeed(seed),
  };
  for (const r of [...residents].sort((a, b) => hash(a.id) - hash(b.id))) {
    const rnd = randomSeed(hash(r.id));
    const c = centers[r.guild];
    const spawn = nodes.filter(
      (p, i) => connected.has(i) && Math.hypot(p.x - c.x, p.z - c.z) < 8,
    );
    const p = spawn[Math.floor(rnd() * spawn.length)];
    const a: Agent = {
      ...r,
      ...p,
      site: null,
      destination: r.guild,
      visits: 0,
      action: "walk",
      nextAction: "walk",
      path: [],
      remaining: 0,
      facing: 0,
      phase: rnd() * Math.PI * 2,
      cooldown: 3 + rnd() * 9,
      partner: null,
      cycles: 0,
      distance: 0,
    };
    world.agents.push(a);
    plan(world, a);
    // Open on an already inhabited commons; the remaining residents walk over from home.
    if (world.agents.length % 3 === 0) {
      const site = activitySites.find(
        (s) => s.id === a.site && s.area === "광장",
      );
      if (site) {
        a.x = site.x;
        a.z = site.z;
        a.path = [];
        a.action = isRide(site.action) ? "queue" : site.action;
        if (site.action === "sled") a.sledStartedAt = world.time;
        a.facing = site.facing;
        a.visits = 1;
      }
    }
  }
  return world;
}
export function setMiningWorkers(world: World, ids: readonly string[]) {
  const chosen = ids.slice(0, 4);
  for (const a of world.agents) {
    const index = chosen.indexOf(a.id);
    if (index >= 0) {
      if (a.partner) {
        const peer = world.agents.find((b) => b.id === a.partner);
        if (peer) {
          peer.partner = null;
          peer.remaining = 0;
        }
      }
      a.partner = null;
      a.site = null;
      a.path = [];
      a.action = "mine";
      a.nextAction = "mine";
      a.remaining = 0;
      a.mineSlot = index;
      const pose = miningPose(index, world.time);
      a.x = pose.x;
      a.z = pose.z;
      a.facing = pose.facing;
    } else if (a.action === "mine") {
      a.mineSlot = undefined;
      a.cooldown = 10;
      plan(world, a);
    }
  }
}
function move(a: Agent, target: Vec, amount: number) {
  const dx = target.x - a.x,
    dz = target.z - a.z,
    d = Math.hypot(dx, dz);
  if (d < 0.01) return;
  const f = Math.min(1, amount / d),
    next = { x: a.x + dx * f, z: a.z + dz * f };
  if (walkable(next, 0.05)) {
    a.x = next.x;
    a.z = next.z;
    a.facing = Math.atan2(dx, dz);
    a.distance += Math.min(amount, d);
  }
}
export function stepWorld(world: World, dt: number, paused = false) {
  if (paused || dt <= 0) return;
  dt = Math.min(dt, 0.1);
  world.time += dt;
  for (const a of world.agents) {
    if (a.action === "mine") {
      const pose = miningPose(a.mineSlot ?? 0, world.time);
      a.x = pose.x;
      a.z = pose.z;
      a.facing = pose.facing;
      continue;
    }
    if (a.action === "sled") {
      a.sledStartedAt ??= world.time;
      if (world.time - a.sledStartedAt >= sledHill.duration) {
        a.cooldown = 10;
        plan(world, a);
      }
      continue;
    }
    if (a.action === "queue" && isRide(a.nextAction)) {
      if (rideCycle(world.time).canBoard) {
        a.action = a.nextAction;
        a.rideBoardedAt = world.time;
      }
      continue;
    }
    if (isRide(a.action)) {
      if (rideCycle(world.time).elapsed >= 39) {
        a.cooldown = 10;
        plan(world, a);
      }
      continue;
    }
    a.cooldown -= dt;
    if (a.action === "walk") {
      const point = a.path[0];
      if (point) {
        move(a, point, dt * (2.1 + (a.phase % 1) * 0.6));
        if (Math.hypot(a.x - point.x, a.z - point.z) < 0.12) a.path.shift();
      } else {
        a.action = isRide(a.nextAction)
          ? "queue"
          : a.nextAction === "walk"
            ? "rest"
            : a.nextAction;
        if (a.action === "sled") a.sledStartedAt = world.time;
        a.remaining = 12 + world.random() * 14;
        if (a.destination === "광장") a.visits++;
        const site = activitySites.find((s) => s.id === a.site);
        if (site) a.facing = site.facing;
      }
    } else {
      a.remaining -= dt;
      if (a.action === "play") {
        const ball = world.balls[a.guild];
        const c = centers[a.guild];
        const target = { x: c.x + ball.x, z: c.z + ball.z };
        const d = Math.hypot(a.x - target.x, a.z - target.z);
        if (d > 1) move(a, target, dt * 1.8);
        else if (Math.hypot(ball.vx, ball.vz) < 1.8) {
          const peers = world.agents.filter(
            (b) => b !== a && b.guild === a.guild && b.action === "play",
          );
          const peer = peers[Math.floor(world.random() * peers.length)];
          const angle = peer
            ? Math.atan2(peer.z - target.z, peer.x - target.x)
            : world.random() * Math.PI * 2;
          ball.vx = Math.cos(angle) * 3;
          ball.vz = Math.sin(angle) * 3;
        }
      }
      if (a.remaining <= 0) {
        a.partner = null;
        a.cooldown = 10;
        plan(world, a);
      }
    }
  }
  // Nearby walkers stop, face each other, and share the same conversation duration.
  for (let i = 0; i < world.agents.length; i++) {
    const a = world.agents[i];
    if (a.action !== "walk" || a.cooldown > 0) continue;
    const b = world.agents
      .slice(i + 1)
      .find(
        (b) =>
          (b.guild === a.guild || (inPlaza(a) && inPlaza(b))) &&
          b.action === "walk" &&
          b.cooldown <= 0 &&
          Math.hypot(a.x - b.x, a.z - b.z) < 1.7,
      );
    if (b) {
      a.site = b.site = null;
      a.action = b.action = "chat";
      a.partner = b.id;
      b.partner = a.id;
      a.remaining = b.remaining = 4.5;
      a.cooldown = b.cooldown = 15;
      a.facing = Math.atan2(b.x - a.x, b.z - a.z);
      b.facing = a.facing + Math.PI;
    }
  }
  for (const [guild, ball] of Object.entries(world.balls)) {
    const c = centers[guild as Guild];
    const nx = ball.x + ball.vx * dt,
      nz = ball.z + ball.vz * dt;
    if (Math.hypot(nx + 6, nz - 4) > 3.6) {
      ball.vx = -(ball.x + 6) * 0.7;
      ball.vz = -(ball.z - 4) * 0.7;
    } else if (walkable({ x: c.x + nx, z: c.z + nz }, 0.1)) {
      ball.x = nx;
      ball.z = nz;
    }
    ball.vx *= Math.exp(-0.65 * dt);
    ball.vz *= Math.exp(-0.65 * dt);
  }
}
