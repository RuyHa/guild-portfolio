import { makeSledPark } from "./sledScenery";
import { makeWinter } from "./winterScenery";
import { plazaSnowmen, villageSnowman } from "./winter";
import { makeRides } from "./rideScenery";
import { mineIsland, mineSlots, miningPose } from "./mining";
import type { Statue } from "../decor";
import * as T from "three";
import type { Guild } from "../../lib/domain";
import {
  centers,
  plazaIsland,
  treeSites,
  bridges,
  activitySites,
  activityPose,
  type World,
} from "./simulation";
export const groundY = 2.31;
export type Scenery = {
  scene: T.Scene;
  occluders: T.Mesh[];
  balls: Record<Guild, T.Mesh>;
  tick: (time: number, world: World, statue: Statue) => void;
  dispose: () => void;
};
export function makeScenery(): Scenery {
  const scene = new T.Scene();
  scene.background = new T.Color("#d4e5ed");
  scene.fog = new T.Fog("#d4e5ed", 380, 700);
  const occluders: T.Mesh[] = [];
  const animated: ((time: number) => void)[] = [];
  const materials = new Map<string, T.MeshStandardMaterial>();
  function mat(color: string) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({ color, roughness: 1, flatShading: true }),
      );
    return materials.get(color)!;
  }
  function mesh(
    g: T.BufferGeometry,
    color: string,
    parent: T.Object3D,
    x = 0,
    y = 0,
    z = 0,
    occlude = false,
  ) {
    const o = new T.Mesh(g, mat(color));
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    parent.add(o);
    if (occlude) occluders.push(o);
    return o;
  }
  const box = (
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    occ = false,
  ) => mesh(new T.BoxGeometry(w, h, d), color, parent, x, y, z, occ);
  const ball = (
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    r: number,
    color: string,
  ) => mesh(new T.IcosahedronGeometry(r, 1), color, parent, x, y, z);
  function tree(parent: T.Object3D, x: number, z: number, size = 1) {
    const g = new T.Group();
    g.position.set(x, groundY, z);
    g.scale.setScalar(size);
    parent.add(g);
    mesh(new T.CylinderGeometry(0.22, 0.35, 2.3, 6), "#98724f", g, 0, 1.15, 0);
    const canopy = ball(g, 0, 3, 0, 1.65, "#577d76");
    canopy.scale.set(1, 0.9, 1);
    const snowCap = mesh(
      new T.SphereGeometry(1.7, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      "#f4fbff",
      g,
      0,
      3.1,
      0,
    );
    snowCap.scale.y = 0.85;
    const snowClump = ball(g, -0.65, 4, 0.2, 0.95, "#f4fbff");
    snowClump.scale.y = 0.48;
    occluders.push(canopy);
    ball(g, -0.65, 3.65, 0.2, 0.9, "#73998c");
    ball(g, 0.75, 2.75, 0.6, 0.85, "#50776b");
    [
      [-0.9, 2.9, 0.95],
      [0.65, 3.45, 0.8],
      [0.95, 2.65, -0.5],
    ].forEach(([xx, y, zz]) => ball(g, xx, y, zz, 0.2, "#efbc61"));
  }
  function house(
    parent: T.Object3D,
    x: number,
    z: number,
    color: string,
    s = 1,
  ) {
    const g = new T.Group();
    g.position.set(x, groundY, z);
    g.scale.setScalar(s);
    parent.add(g);
    box(g, 0, 0.15, 0, 3.4, 0.3, 3.5, "#c7b49b");
    box(g, 0, 1.7, 0, 3.2, 3.1, 3, "#fff1d0", true);
    const roof = mesh(
      new T.ConeGeometry(2.85, 1.9, 4),
      color,
      g,
      0,
      4.1,
      0,
      true,
    );
    roof.rotation.y = Math.PI / 4;
    const roofSnow = mesh(
      new T.ConeGeometry(2.88, 1.9, 4),
      "#f4fbff",
      g,
      0,
      4.24,
      0,
    );
    roofSnow.rotation.y = Math.PI / 4;
    for (const xx of [-1.7, -0.8, 0.6, 1.6]) {
      const icicle = mesh(
        new T.ConeGeometry(0.055, 0.24 + Math.abs(xx) * 0.1, 5),
        "#d9f0f7",
        g,
        xx,
        3.2,
        2,
      );
      icicle.rotation.z = Math.PI;
    }
    box(g, 0, 1, 1.54, 0.8, 1.8, 0.13, "#8caa8e");
    ball(g, 0.22, 1, 1.64, 0.06, "#dbc68d");
    for (const xx of [-1, 1]) {
      box(g, xx, 1.85, 1.55, 0.65, 0.85, 0.1, "#b4dfdc");
      box(g, xx, 1.85, 1.62, 0.06, 0.9, 0.1, "#fef7db");
      box(g, xx, 1.85, 1.63, 0.7, 0.06, 0.1, "#fef7db");
    }
    box(g, 1, 4.3, -0.5, 0.45, 1.3, 0.5, "#d9c29c");
    const smoke = ball(g, 1, 5.5, -0.5, 0.35, "#f2f3e6");
    smoke.castShadow = false;
    animated.push((t) => {
      smoke.position.y = 5.5 + ((t * 0.35 + x) % 1.5);
      smoke.scale.setScalar(0.6 + (smoke.position.y - 5.5) * 0.35);
    });
  }
  function bench(parent: T.Object3D, x: number, z: number, flip = false) {
    const g = new T.Group();
    g.position.set(x, groundY, z);
    if (flip) g.rotation.y = Math.PI;
    parent.add(g);
    box(g, 0, 0.65, 0, 2.3, 0.16, 0.7, "#bda078");
    box(g, 0, 1.2, -0.35, 2.3, 0.65, 0.12, "#c8af85");
    box(g, 0, 1.57, -0.35, 2.36, 0.1, 0.2, "#f4fbff");
    for (const xx of [-0.85, 0.85])
      box(g, xx, 0.32, 0, 0.15, 0.65, 0.55, "#78694f");
  }
  function dock(parent: T.Object3D) {
    for (let i = 0; i < 10; i++)
      box(parent, 0, 1.95, 11.7 + i * 0.55, 2.8, 0.22, 0.48, "#c5a478");
    for (const x of [-1.4, 1.4])
      for (const z of [12, 15.8])
        mesh(
          new T.CylinderGeometry(0.13, 0.17, 3, 6),
          "#a78c65",
          parent,
          x,
          1.6,
          z,
        );
    const boat = new T.Group();
    boat.position.set(4, 0.3, 17);
    parent.add(boat);
    const hull = mesh(new T.SphereGeometry(1, 10, 6), "#c08862", boat);
    hull.scale.set(1, 0.5, 2.3);
    box(boat, 0, 1.6, 0, 0.08, 3.2, 0.08, "#b59c6b");
    const sail = new T.BufferGeometry();
    sail.setAttribute(
      "position",
      new T.Float32BufferAttribute([0, 0.3, 0, 0, 3, 0, 0, 0.3, 1.7], 3),
    );
    sail.computeVertexNormals();
    const sailMat = new T.MeshStandardMaterial({
      color: "#fff4d4",
      side: T.DoubleSide,
      roughness: 1,
    });
    boat.add(new T.Mesh(sail, sailMat));
    animated.push((t) => {
      boat.position.y = 0.3 + Math.sin(t * 0.9) * 0.1;
      boat.rotation.z = Math.sin(t * 0.7) * 0.06;
    });
  }
  function fire(parent: T.Object3D) {
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      ball(
        parent,
        5 + Math.cos(a),
        groundY + 0.15,
        5 + Math.sin(a),
        0.3,
        "#9d9b86",
      );
    }
    for (const a of [-0.7, 0.7]) {
      const log = mesh(
        new T.CylinderGeometry(0.16, 0.19, 1.7, 6),
        "#826346",
        parent,
        5,
        groundY + 0.25,
        5,
      );
      log.rotation.z = Math.PI / 2;
      log.rotation.y = a;
    }
    const flame = mesh(
      new T.ConeGeometry(0.45, 1.2, 7),
      "#f3a34b",
      parent,
      5,
      groundY + 0.7,
      5,
    );
    flame.castShadow = false;
    const inner = mesh(
      new T.ConeGeometry(0.25, 0.8, 6),
      "#ffe0a0",
      parent,
      5,
      groundY + 0.55,
      5.2,
    );
    inner.castShadow = false;
    animated.push((t) => {
      flame.scale.set(
        1 + Math.sin(t * 7) * 0.1,
        1 + Math.sin(t * 10) * 0.18,
        1,
      );
      inner.scale.y = 1 + Math.cos(t * 8) * 0.2;
    });
  }
  const balls = {} as Record<Guild, T.Mesh>;
  (Object.keys(centers) as Guild[]).forEach((guild, idx) => {
    const c = centers[guild],
      g = new T.Group();
    g.position.set(c.x, 0, c.z);
    scene.add(g);
    const cliff = mesh(
      new T.CylinderGeometry(18.2, 16.8, 3, 48),
      "#a9bec6",
      g,
      0,
      0.2,
      0,
    );
    cliff.scale.z = 0.78;
    const sand = mesh(
      new T.CylinderGeometry(18.8, 18.2, 0.5, 48),
      "#d4e4e9",
      g,
      0,
      1.9,
      0,
    );
    sand.scale.z = 0.78;
    const grass = mesh(
      new T.CylinderGeometry(17.5, 17.6, 0.22, 48),
      "#e8f2f5",
      g,
      0,
      2.2,
      0,
    );
    grass.scale.z = 0.78;
    const shore = mesh(
      new T.RingGeometry(18.8, 19.2, 64),
      "#d8f2dd",
      g,
      0,
      0.1,
      0,
    );
    shore.rotation.x = -Math.PI / 2;
    shore.scale.y = 0.78;
    shore.castShadow = false;
    animated.push((t) =>
      shore.scale.set(
        1 + Math.sin(t * 0.5 + idx) * 0.01,
        0.78 * (1 + Math.sin(t * 0.5 + idx) * 0.01),
        1,
      ),
    );
    const plaza = mesh(
      new T.CircleGeometry(3.8, 32),
      "#c7d6d7",
      g,
      0,
      groundY + 0.015,
      0,
    );
    plaza.rotation.x = -Math.PI / 2;
    box(g, 0, groundY + 0.01, 2, 1.9, 0.04, 18, "#c7d6d7");
    box(g, 0, groundY + 0.012, 0, 21, 0.04, 1.7, "#c7d6d7");
    const color = ["#d88576", "#75adbd", "#dcb661"][idx];
    house(g, -9, -6, color);
    house(g, 9, -6, color);
    house(g, -12, 2, color, 0.68);
    house(g, 12, 2, color, 0.68);
    if (guild === "지존") {
      house(g, 0, -8, color, 1.4);
      const clock = mesh(
        new T.CircleGeometry(0.55, 24),
        "#fff9dd",
        g,
        0,
        6.65,
        -5.8,
      );
      clock.rotation.y = 0;
      box(g, 0, 6.8, -5.76, 0.06, 0.35, 0.04, "#6d816a");
      box(g, 0.13, 6.65, -5.75, 0.27, 0.06, 0.04, "#6d816a");
    } else if (guild === "좀쓴") {
      mesh(
        new T.CylinderGeometry(1.05, 1.8, 7, 12),
        "#fff2d0",
        g,
        0,
        groundY + 3.5,
        -8,
        true,
      );
      mesh(
        new T.CylinderGeometry(1.27, 1.4, 1.25, 12),
        color,
        g,
        0,
        groundY + 3,
        -8,
        true,
      );
      mesh(
        new T.CylinderGeometry(1.1, 1.25, 1.25, 12),
        color,
        g,
        0,
        groundY + 5.2,
        -8,
        true,
      );
      mesh(
        new T.CylinderGeometry(1.25, 1.25, 1.1, 12),
        "#9cd9d9",
        g,
        0,
        groundY + 7.2,
        -8,
        true,
      );
      mesh(
        new T.ConeGeometry(1.6, 1.1, 12),
        color,
        g,
        0,
        groundY + 8.3,
        -8,
        true,
      );
    } else {
      mesh(
        new T.CylinderGeometry(1.2, 2, 5, 8),
        "#f8e5ba",
        g,
        0,
        groundY + 2.5,
        -8,
        true,
      );
      mesh(new T.ConeGeometry(2.2, 2, 8), color, g, 0, groundY + 5.8, -8, true);
      const rotor = new T.Group();
      rotor.position.set(0, groundY + 4.4, -6.45);
      g.add(rotor);
      for (let j = 0; j < 4; j++) {
        const blade = new T.Group();
        blade.rotation.z = (j * Math.PI) / 2;
        rotor.add(blade);
        box(blade, 0, 1.4, 0, 0.18, 2.8, 0.15, "#a58a61");
        box(blade, 0.25, 1.8, 0.05, 0.65, 1.8, 0.1, "#f9efd2");
      }
      ball(rotor, 0, 0, 0.1, 0.26, "#b4996e");
      animated.push((t) => (rotor.rotation.z = t * 0.35));
    }
    for (const p of treeSites) tree(g, p.x, p.z, p.size);
    bench(g, -10, 0);
    bench(g, 10, 0, true);
    dock(g);
    fire(g);
    const b = mesh(
      new T.SphereGeometry(0.48, 12, 8),
      "#f8f1d0",
      g,
      -6,
      groundY + 0.48,
      4,
    );
    const band = mesh(new T.TorusGeometry(0.48, 0.025, 6, 16), "#e99c7a", b);
    band.rotation.x = Math.PI / 2;
    balls[guild] = b;
    for (let i = 0; i < 16; i++) {
      const x = -13 + (i % 8) * 3.6,
        z = -10 + Math.floor(i / 8) * 18;
      if (Math.abs(x) < 2) continue;
      const flower = ball(
        g,
        x,
        groundY + 0.3,
        z,
        0.13,
        i % 2 ? "#f8e4a0" : "#f0b9ae",
      );
      flower.castShadow = false;
    }
  });
  // A shared island and continuous boardwalks connect the three home villages.
  const commons = new T.Group();
  scene.add(commons);
  for (const [radius, h, y, color] of [
    [plazaIsland.radiusX + 1.6, 3, 0.2, "#a9bec6"],
    [plazaIsland.radiusX + 2.1, 0.5, 1.9, "#d4e4e9"],
    [plazaIsland.radiusX + 1, 0.22, 2.2, "#e8f2f5"],
  ] as const) {
    const m = mesh(
      new T.CylinderGeometry(radius, radius, h, 64),
      color,
      commons,
      0,
      y,
      0,
    );
    m.scale.z = plazaIsland.radiusZ / plazaIsland.radiusX;
  }
  const paving = mesh(
    new T.CircleGeometry(6.3, 48),
    "#d1dde0",
    commons,
    0,
    groundY + 0.02,
    0,
  );
  paving.rotation.x = -Math.PI / 2;
  for (const bridge of bridges) {
    const dx = bridge.to.x,
      dz = bridge.to.z,
      len = Math.hypot(dx, dz),
      ux = dx / len,
      uz = dz / len;
    const start =
      1 / Math.hypot(ux / plazaIsland.radiusX, uz / plazaIsland.radiusZ) - 3;
    // End on safe interior terrain, with planks at exactly the walking height.
    for (let d = start; d < len - 8; d += 0.65) {
      const plank = box(
        scene,
        ux * d,
        groundY - 0.12,
        uz * d,
        4.6,
        0.24,
        0.58,
        "#c7a678",
      );
      plank.rotation.y = Math.atan2(ux, uz);
      if (Math.round(d / 0.65) % 5 === 0)
        for (const side of [-1, 1]) {
          box(
            scene,
            ux * d + uz * side * 2.25,
            groundY + 0.55,
            uz * d - ux * side * 2.25,
            0.18,
            1.4,
            0.18,
            "#9b7c53",
          );
        }
    }
    for (const side of [-1, 1]) {
      const length = len - 8 - start,
        mid = start + length / 2;
      const rail = box(
        scene,
        ux * mid + uz * side * 2.25,
        groundY + 1.1,
        uz * mid - ux * side * 2.25,
        0.1,
        0.12,
        length,
        "#ddc89b",
      );
      rail.rotation.y = Math.atan2(ux, uz);
    }
  }
  // Central monument; shape and finish are public presentation settings.
  mesh(
    new T.CylinderGeometry(2.35, 2.6, 0.4, 32),
    "#d8ccb0",
    commons,
    0,
    groundY + 0.2,
    0,
  );
  box(commons, 0, groundY + 1.05, 0, 2.8, 1.7, 2.6, "#b5b6a1", true);
  box(commons, 0, groundY + 1.96, 0, 3.15, 0.2, 2.95, "#e9ddbd");
  box(commons, 0, groundY + 1.1, 1.32, 1.75, 0.7, 0.06, "#8e8060");
  const statueMaterial = new T.MeshStandardMaterial({
    color: "#d2ae58",
    metalness: 0.55,
    roughness: 0.55,
    flatShading: true,
  });
  const shapes = {
    hero: new T.Group(),
    trophy: new T.Group(),
    star: new T.Group(),
  };
  for (const g of Object.values(shapes)) {
    g.position.set(0, groundY + 2.1, 0);
    commons.add(g);
  }
  function sculpt(
    geometry: T.BufferGeometry,
    parent: T.Group,
    x = 0,
    y = 0,
    z = 0,
  ) {
    const m = new T.Mesh(geometry, statueMaterial);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const hero = shapes.hero;
  for (const x of [-0.42, 0.42]) {
    sculpt(new T.CylinderGeometry(0.24, 0.3, 1.3, 8), hero, x, 0.65, 0);
    sculpt(new T.BoxGeometry(0.58, 0.3, 0.85), hero, x, 0.14, 0.18);
  }
  sculpt(new T.CylinderGeometry(0.73, 0.6, 1.4, 8), hero, 0, 1.85, 0);
  sculpt(new T.SphereGeometry(0.65, 12, 8), hero, 0, 3.12, 0);
  sculpt(new T.ConeGeometry(0.85, 0.7, 8), hero, 0, 3.7, 0);
  const cape = sculpt(new T.ConeGeometry(1.1, 2.1, 4), hero, 0, 1.6, -0.48);
  cape.scale.z = 0.35;
  const arm = sculpt(
    new T.CylinderGeometry(0.2, 0.23, 1.4, 8),
    hero,
    -0.93,
    2.1,
    0,
  );
  arm.rotation.z = -0.35;
  const raised = sculpt(
    new T.CylinderGeometry(0.2, 0.23, 1.5, 8),
    hero,
    0.92,
    2.8,
    0,
  );
  raised.rotation.z = -0.45;
  sculpt(new T.BoxGeometry(0.2, 2.9, 0.15), hero, 1.45, 3.8, 0);
  sculpt(new T.BoxGeometry(0.85, 0.14, 0.25), hero, 1.45, 2.8, 0);
  const trophy = shapes.trophy;
  sculpt(new T.CylinderGeometry(0.9, 1.1, 0.3, 12), trophy, 0, 0.15, 0);
  sculpt(new T.CylinderGeometry(0.23, 0.4, 1.3, 10), trophy, 0, 0.9, 0);
  sculpt(new T.CylinderGeometry(1.2, 0.5, 1.5, 16), trophy, 0, 2.2, 0);
  for (const x of [-1.2, 1.2])
    sculpt(new T.TorusGeometry(0.65, 0.14, 8, 20), trophy, x, 2.35, 0);
  sculpt(new T.IcosahedronGeometry(0.45, 0), trophy, 0, 3.4, 0);
  const starShape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5,
      r = i % 2 ? 0.7 : 1.6;
    const x = Math.cos(a) * r,
      y = Math.sin(a) * r;
    if (i === 0) starShape.moveTo(x, y);
    else starShape.lineTo(x, y);
  }
  starShape.closePath();
  sculpt(new T.CylinderGeometry(0.2, 0.4, 1.2, 8), shapes.star, 0, 0.6, 0);
  sculpt(
    new T.ExtrudeGeometry(starShape, {
      depth: 0.38,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: 0.09,
      bevelThickness: 0.09,
    }),
    shapes.star,
    0,
    2.6,
    -0.2,
  );
  let statueKey = "";
  function updateStatue(statue: Statue) {
    const key = statue.style + statue.material;
    if (key === statueKey) return;
    statueKey = key;
    for (const [style, g] of Object.entries(shapes))
      g.visible = style === statue.style;
    statueMaterial.color.set(
      { gold: "#d2ae58", bronze: "#99704d", stone: "#a8b1ac" }[statue.material],
    );
    statueMaterial.metalness = statue.material === "stone" ? 0 : 0.55;
  }
  const camp = new T.Group();
  camp.position.set(3, 0, 0);
  commons.add(camp);
  fire(camp);
  for (const p of [
    { x: 5.5, z: 5 },
    { x: 10.5, z: 5 },
    { x: 8, z: 7.5 },
  ])
    mesh(
      new T.CylinderGeometry(0.65, 0.75, 0.55, 9),
      "#a28159",
      commons,
      p.x,
      groundY + 0.27,
      p.z,
    );
  // A two-seat swing set, each seat moving with its current rider.
  for (const x of [-17, -9])
    for (const dz of [-1.4, 1.4]) {
      const leg = box(
        commons,
        x,
        groundY + 1.9,
        13 + dz,
        0.24,
        4.1,
        0.24,
        "#a5855d",
      );
      leg.rotation.x = dz > 0 ? -0.25 : 0.25;
    }
  box(commons, -13, groundY + 3.85, 13, 9, 0.3, 0.35, "#e0b66e");
  const seatAnimations: {
    site: string;
    update: (t: number, active: boolean) => void;
  }[] = [];
  for (const site of activitySites.filter((s) => s.action === "swing")) {
    const pivot = new T.Group();
    pivot.position.set(site.x, groundY + 3.6, site.z);
    commons.add(pivot);
    for (const x of [-0.65, 0.65])
      box(pivot, x, -1.4, 0, 0.05, 2.8, 0.05, "#eee5c6");
    box(pivot, 0, -2.8, 0, 1.6, 0.15, 0.8, "#76b2ac");
    seatAnimations.push({
      site: site.id,
      update: (t, active) =>
        (pivot.rotation.x = active ? -activityPose(site, t).tilt : 0),
    });
  }
  const seesaw = new T.Group();
  seesaw.position.set(12, groundY + 0.85, 13);
  commons.add(seesaw);
  mesh(
    new T.ConeGeometry(0.7, 0.85, 3),
    "#d8b173",
    commons,
    12,
    groundY + 0.4,
    13,
  );
  box(seesaw, 0, 0, 0, 6.4, 0.2, 0.65, "#efac8d");
  for (const x of [-2.4, 2.4]) {
    box(seesaw, x, 0.12, 0, 0.95, 0.2, 0.9, "#92b9ae");
    box(seesaw, x * 0.7, 0.5, 0, 0.1, 0.9, 0.1, "#e7d8ad");
  }
  // Picnic rug, basket, teapot and fruit; low props stay below seated residents.
  box(commons, -9.5, groundY + 0.03, 6.5, 5.5, 0.05, 5, "#eeb7a4");
  for (let i = 0; i < 5; i++)
    box(
      commons,
      -11.7 + i * 1.1,
      groundY + 0.07,
      6.5,
      0.12,
      0.025,
      5,
      "#fff0ce",
    );
  for (let i = 0; i < 5; i++)
    box(
      commons,
      -9.5,
      groundY + 0.07,
      4.4 + i * 1.1,
      5.5,
      0.025,
      0.12,
      "#fff0ce",
    );
  box(commons, -9.5, groundY + 0.3, 6.5, 0.9, 0.6, 0.65, "#b89561");
  for (let i = 0; i < 3; i++)
    ball(
      commons,
      -10.1 + i * 0.5,
      groundY + 0.2,
      6,
      0.18,
      i % 2 ? "#ecc561" : "#dc8a6b",
    );
  // Music corner: wooden stage and bunting.
  box(commons, 0, groundY + 0.08, -11, 9, 0.16, 3.5, "#c9ab80");
  for (const x of [-4.7, 4.7])
    box(commons, x, groundY + 2, -12.5, 0.13, 4, 0.13, "#aa8a5c");
  for (let i = 0; i < 9; i++) {
    const flag = mesh(
      new T.ConeGeometry(0.3, 0.65, 3),
      ["#df9b89", "#8bc2bd", "#efd483"][i % 3],
      commons,
      -4 + i,
      groundY + 3.4 + Math.abs(i - 4) * 0.08,
      -12.5,
    );
    flag.rotation.z = Math.PI;
  }
  for (const x of [-27, 27])
    for (let i = 0; i < 7; i++) {
      box(commons, x, groundY + 0.16, -2 + i * 0.7, 0.9, 0.32, 0.6, "#bca47a");
      const stem = box(
        commons,
        x,
        groundY + 0.55,
        -2 + i * 0.7,
        0.04,
        0.55,
        0.04,
        "#77a264",
      );
      stem.castShadow = false;
      ball(
        commons,
        x,
        groundY + 0.85,
        -2 + i * 0.7,
        0.22,
        i % 2 ? "#efd67b" : "#dda4bf",
      );
    }
  bench(commons, -16, 7);
  bench(commons, 14, 8);
  for (const [x, z] of [
    [-27, 6],
    [27, 6],
    [-20, 17],
    [20, 17],
  ])
    tree(commons, x, z, 0.7);
  const amusement = makeRides(commons, groundY);
  const sledPark = makeSledPark(scene, groundY);
  occluders.push(...sledPark.occluders);
  const winter = makeWinter(scene, groundY, [
    ...plazaSnowmen.map((p, i) => ({
      ...p,
      scale: 1,
      color: i ? "#628fa8" : "#bb3549",
    })),
    ...Object.values(centers).map((c, i) => ({
      x: c.x + villageSnowman.x,
      z: c.z + villageSnowman.z,
      scale: 0.85,
      color: ["#bb3549", "#628fa8", "#c39846"][i],
    })),
  ]);
  occluders.push(...winter.occluders);
  // A separate rocky mining island replaces the old plaza jail.
  const mine = new T.Group();
  mine.position.set(mineIsland.x, 0, mineIsland.z);
  scene.add(mine);
  for (const [radius, h, y, color] of [
    [11.8, 3, 0.2, "#8a9695"],
    [12.1, 0.45, 1.9, "#c4bea7"],
    [11.5, 0.25, 2.2, "#dce8ed"],
  ] as const) {
    const island = mesh(
      new T.CylinderGeometry(radius, radius * 0.94, h, 32),
      color,
      mine,
      0,
      y,
      0,
    );
    island.scale.z = mineIsland.radiusZ / mineIsland.radiusX;
  }
  const quarry = new T.Group();
  quarry.position.y = groundY;
  mine.add(quarry);
  // Layered stone ridges around a timber-supported mine opening.
  for (const [x, z, r, h] of [
    [-3, -4, 3.3, 4],
    [0, -5, 4.1, 6],
    [3.4, -4.3, 3.2, 4.6],
    [-6.6, -3, 2.1, 2.4],
    [6.7, -3.5, 2.3, 3],
  ] as const) {
    const stone = mesh(
      new T.DodecahedronGeometry(r, 0),
      "#798b8b",
      quarry,
      x,
      h / 2,
      z,
      true,
    );
    stone.scale.y = h / r;
    stone.rotation.z = x * 0.13;
  }
  box(quarry, 0, 1.9, -1.9, 3.8, 3.8, 0.12, "#293c40");
  for (const x of [-2, 2]) box(quarry, x, 1.9, -1.65, 0.5, 3.8, 0.5, "#9a7652");
  box(quarry, 0, 3.9, -1.65, 4.6, 0.5, 0.65, "#b28b5f");
  for (const x of [-1.55, 1.55]) {
    const brace = box(quarry, x, 3.2, -1.3, 0.23, 1.4, 0.23, "#d3aa70");
    brace.rotation.z = x > 0 ? -0.65 : 0.65;
    box(quarry, x, 2.5, -1.1, 0.28, 0.4, 0.28, "#ffe0a0");
  }
  for (let z = -1; z < 6; z += 0.65)
    box(quarry, 0, 0.08, z, 1.9, 0.16, 0.25, "#80694f");
  for (const x of [-0.65, 0.65])
    box(quarry, x, 0.2, 2.4, 0.1, 0.13, 7.5, "#566c6b");
  const orePalette = ["#6ccac6", "#e7bc62", "#a68aca", "#b8dfe2"];
  const mineAnimations = mineSlots.map((slot, index) => {
    const x = slot.x - mineIsland.x,
      z = slot.z - mineIsland.z;
    const ore = new T.Group();
    ore.position.set(x + 1.05, 0, z - 0.75);
    quarry.add(ore);
    const boulder = mesh(
      new T.DodecahedronGeometry(1.12, 0),
      "#697b80",
      ore,
      0,
      0.72,
      0,
    );
    boulder.scale.set(1, 0.8, 0.85);
    for (let i = 0; i < 5; i++) {
      const crystal = mesh(
        new T.OctahedronGeometry(0.3 + (i % 2) * 0.13, 0),
        orePalette[index],
        ore,
        Math.cos(i * 1.3) * 0.65,
        0.9 + (i % 2) * 0.4,
        Math.sin(i * 1.3) * 0.55,
      );
      crystal.rotation.set(i * 0.3, 0, i * 0.6);
    }
    const cart = new T.Group();
    cart.position.set(x, 0, z + 4.2);
    quarry.add(cart);
    box(cart, 0, 0.65, 0, 1.8, 0.18, 1.3, "#485d60");
    for (const side of [-1, 1]) {
      box(cart, side * 0.83, 1, 0, 0.15, 0.8, 1.35, "#789092");
      box(cart, 0, 1, side * 0.59, 1.8, 0.8, 0.15, "#789092");
      for (const axle of [-0.58, 0.58]) {
        const wheel = mesh(
          new T.CylinderGeometry(0.26, 0.26, 0.16, 10),
          "#405356",
          cart,
          axle,
          0.35,
          side * 0.7,
        );
        wheel.rotation.x = Math.PI / 2;
      }
    }
    const cargo = mesh(
      new T.DodecahedronGeometry(0.52, 0),
      orePalette[index],
      cart,
      0,
      1.1,
      0,
    );
    const pick = new T.Group();
    scene.add(pick);
    const handle = box(pick, 0, 0.45, 0, 0.12, 1.65, 0.12, "#b18a5a");
    handle.rotation.z = 0.06;
    box(pick, 0, 1.2, 0, 1.2, 0.18, 0.2, "#c4d5d3");
    for (const side of [-1, 1]) {
      const tip = mesh(
        new T.ConeGeometry(0.14, 0.5, 4),
        "#a8bfbd",
        pick,
        side * 0.69,
        1.05,
        0,
      );
      tip.rotation.z = side * 1.1;
    }
    const carried = new T.Group();
    scene.add(carried);
    box(carried, 0, 0, 0, 0.75, 0.45, 0.6, "#927854");
    mesh(
      new T.DodecahedronGeometry(0.4, 0),
      orePalette[index],
      carried,
      0,
      0.32,
      0,
    );
    const sparks = Array.from({ length: 5 }, (_, i) =>
      mesh(
        new T.OctahedronGeometry(0.08, 0),
        i % 2 ? "#fff1b6" : orePalette[index],
        scene,
      ),
    );
    return { slot: index, pick, carried, cargo, sparks };
  });
  // Supplies, spare timber and a small crane complete the working island.
  for (const [x, z] of [
    [-8, 3],
    [-8, 4.2],
    [7, 5],
  ]) {
    box(quarry, x, 0.55, z, 1.3, 1.1, 1.2, "#a1845c");
    for (const offset of [-0.4, 0.4])
      box(quarry, x + offset, 0.55, z + 0.61, 0.09, 1.15, 0.03, "#d5b784");
  }
  for (let i = 0; i < 3; i++) {
    const log = mesh(
      new T.CylinderGeometry(0.25, 0.25, 2.8, 9),
      "#98754f",
      quarry,
      -6.8 + i * 0.48,
      0.35,
      5.5,
    );
    log.rotation.x = Math.PI / 2;
  }
  box(quarry, 8, 2.6, -0.5, 0.35, 5.2, 0.35, "#8d7757");
  box(quarry, 6.7, 5.1, -0.5, 3, 0.25, 0.3, "#b99965");
  box(quarry, 5.4, 3.9, -0.5, 0.045, 2.4, 0.045, "#5a6055");
  // Props are shown only while a resident is using that activity slot.
  const activityProps = activitySites
    .filter((s) => s.area === "광장")
    .map((site) => {
      const prop = new T.Group();
      prop.position.set(site.x, groundY, site.z);
      commons.add(prop);
      if (site.action === "camp") {
        const stick = box(prop, 0.6, 1.1, 0, 1.9, 0.045, 0.045, "#906b44");
        stick.rotation.z = -0.15;
        box(prop, 1.5, 0.95, 0, 0.25, 0.25, 0.25, "#fff0d5");
        prop.rotation.y = Math.atan2(-(5 - site.z), 8 - site.x);
      } else if (site.action === "music") {
        const guitar = ball(prop, 0.6, 0.7, 0.4, 0.42, "#bb8150");
        guitar.scale.set(0.8, 1, 0.3);
        const neck = box(prop, 0.76, 1.3, 0.4, 0.12, 1, 0.13, "#7a6048");
        neck.rotation.z = -0.3;
        ball(prop, 0.6, 0.75, 0.55, 0.12, "#4e5845");
      } else if (site.action === "bubble") {
        for (let i = 0; i < 5; i++) {
          const bubbleMesh = new T.Mesh(
            new T.SphereGeometry(0.15 + i * 0.035, 10, 8),
            new T.MeshStandardMaterial({
              color: ["#f8cee5", "#bef5ec", "#faf0b9"][i % 3],
              transparent: true,
              opacity: 0.48,
              roughness: 0.1,
            }),
          );
          prop.add(bubbleMesh);
          animated.push((t) => {
            const v = (t * 0.25 + i / 5) % 1;
            bubbleMesh.position.set(
              Math.sin(t + i) * 0.7 + v,
              0.8 + v * 3,
              Math.cos(i) * 0.6,
            );
          });
        }
      } else if (site.action === "garden") {
        mesh(
          new T.CylinderGeometry(0.25, 0.3, 0.45, 10),
          "#80bdc3",
          prop,
          0.7,
          0.9,
          0.4,
        );
        const spout = box(prop, 1, 0.9, 0.4, 0.55, 0.1, 0.1, "#80bdc3");
        spout.rotation.z = -0.35;
        for (let i = 0; i < 4; i++) {
          const drop = ball(prop, 1.3, 0.6, 0.4, 0.045, "#bcebf0");
          animated.push(
            (t) => (drop.position.y = 0.8 - ((t * 0.6 + i / 4) % 1) * 0.7),
          );
        }
      } else if (site.action === "picnic")
        mesh(
          new T.CylinderGeometry(0.13, 0.1, 0.22, 10),
          "#faf0cf",
          prop,
          0.6,
          0.4,
          0.4,
        );
      return { site, prop };
    });

  const waterUniforms = { time: { value: 0 } };
  const waterMat = new T.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: `uniform float time; varying vec3 vP; void main(){vec3 p=position;p.z+=sin(p.x*.13+time*.6)*.14+cos(p.y*.17+time*.45)*.12;vP=p;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float time; varying vec3 vP; void main(){float w=sin(vP.x*.7+vP.y*.9+time)*sin(vP.x*.24-vP.y*.37-time*.4);vec3 c=mix(vec3(.25,.45,.56),vec3(.43,.65,.73),w*.15+.5);float glint=pow(max(0.,sin(vP.x*1.7+vP.y*2.+time)*cos(vP.y*1.2-time*.7)),24.);gl_FragColor=vec4(c+glint*.045,1.);}`,
  });
  const sea = new T.Mesh(new T.PlaneGeometry(600, 600, 100, 100), waterMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.3;
  scene.add(sea);
  animated.push((t) => (waterUniforms.time.value = t));
  for (let i = 0; i < 7; i++) {
    const cloud = new T.Group();
    cloud.position.set(-90 + i * 30, 20 + (i % 3) * 4, -95 - (i % 2) * 20);
    scene.add(cloud);
    for (let j = 0; j < 4; j++) {
      const p = ball(cloud, j * 2, Math.sin(j) * 0.5, 0, 2.4, "#f6fbec");
      p.scale.set(1.5, 0.55, 1);
      p.castShadow = false;
    }
    const x = cloud.position.x;
    animated.push((t) => (cloud.position.x = x + Math.sin(t * 0.015 + i) * 4));
  }
  for (let i = 0; i < 5; i++) {
    const bird = new T.Group();
    scene.add(bird);
    const a = box(bird, -0.35, 0, 0, 0.8, 0.08, 0.25, "#fffae9"),
      b = box(bird, 0.35, 0, 0, 0.8, 0.08, 0.25, "#fffae9");
    animated.push((t) => {
      const angle = t * 0.09 + i * 1.2;
      bird.position.set(
        Math.cos(angle) * 50,
        12 + Math.sin(t * 0.5 + i),
        Math.sin(angle) * 40,
      );
      bird.rotation.y = -angle;
      a.rotation.z = Math.sin(t * 5 + i) * 0.45;
      b.rotation.z = -a.rotation.z;
    });
  }
  scene.add(new T.HemisphereLight("#e9f5ff", "#91a8ba", 2.5));
  const sun = new T.DirectionalLight("#fff3e5", 2.3);
  sun.position.set(-35, 65, 35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -65;
  sun.shadow.camera.right = 65;
  sun.shadow.camera.top = 65;
  sun.shadow.camera.bottom = -65;
  sun.shadow.camera.far = 160;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  function dispose() {
    const gs = new Set<T.BufferGeometry>(),
      ms = new Set<T.Material>();
    scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points) {
        gs.add(o.geometry);
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) =>
          ms.add(m),
        );
      }
    });
    gs.forEach((g) => g.dispose());
    ms.forEach((m) => m.dispose());
  }
  return {
    scene,
    occluders,
    balls,
    tick: (t, world, statue) => {
      updateStatue(statue);
      mineAnimations.forEach(({ slot, pick, carried, cargo, sparks }) => {
        const worker = world.agents.find(
          (a) => a.action === "mine" && a.mineSlot === slot,
        );
        const pose = miningPose(slot, t);
        pick.visible = !!worker && pose.stage === "strike";
        pick.position.set(pose.x + 0.75, groundY + 0.85, pose.z - 0.12);
        pick.rotation.z = -pose.pickAngle;
        carried.visible =
          !!worker && (pose.stage === "carry" || pose.stage === "unload");
        carried.position.set(pose.x + 0.65, groundY + 1.05, pose.z + 0.28);
        cargo.scale.setScalar(
          worker ? 0.8 + Math.min(1, Math.floor(t / 13) * 0.04) : 1,
        );
        sparks.forEach((chip, i) => {
          chip.visible = !!worker && pose.impact;
          chip.position.set(
            mineSlots[slot].x + 1.05 + Math.cos(i * 1.3) * 0.55,
            groundY + 1.2 + (i % 3) * 0.2,
            mineSlots[slot].z - 0.6 + Math.sin(i * 1.3) * 0.4,
          );
        });
      });
      amusement.tick(t);
      winter.tick(t);
      sledPark.tick(world);
      animated.forEach((f) => f(t));
      const occupied = new Set(
        world.agents
          .filter((a) => a.action !== "walk" && a.action !== "chat")
          .map((a) => a.site),
      );
      seatAnimations.forEach((s) => s.update(t, occupied.has(s.site)));
      seesaw.rotation.z = world.agents.some((a) => a.action === "seesaw")
        ? Math.sin(t * 1.8) * 0.22
        : 0;
      activityProps.forEach(({ site, prop }) => {
        prop.visible = occupied.has(site.id);
      });
    },
    dispose,
  };
}
