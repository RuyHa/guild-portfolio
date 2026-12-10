import * as T from "three";
import { rides, rideCycle, rideSeatPose } from "./rides";

// Both mechanisms use the same clock and seat transforms as their passengers.
export function makeRides(parent: T.Group, groundY: number) {
  const materials = new Map<string, T.MeshStandardMaterial>();
  function shape(
    group: T.Object3D,
    geometry: T.BufferGeometry,
    color: string,
    x = 0,
    y = 0,
    z = 0,
  ) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({
          color,
          roughness: 0.8,
          flatShading: true,
        }),
      );
    const mesh = new T.Mesh(geometry, materials.get(color)!);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  const box = (
    g: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
  ) => shape(g, new T.BoxGeometry(w, h, d), c, x, y, z);
  function beam(
    g: T.Object3D,
    from: number[],
    to: number[],
    radius: number,
    color: string,
  ) {
    const a = new T.Vector3(...from),
      b = new T.Vector3(...to),
      delta = b.clone().sub(a);
    const mesh = shape(
      g,
      new T.CylinderGeometry(radius, radius, delta.length(), 8),
      color,
    );
    mesh.position.copy(a.add(b).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      delta.normalize(),
    );
    return mesh;
  }
  const carousel = new T.Group();
  carousel.position.set(rides.carousel.x, groundY, rides.carousel.z);
  parent.add(carousel);
  shape(
    carousel,
    new T.CylinderGeometry(5.8, 6.1, 0.28, 48),
    "#dccca7",
    0,
    0.14,
  );
  shape(
    carousel,
    new T.CylinderGeometry(5.45, 5.45, 0.36, 48),
    "#9ecac3",
    0,
    0.4,
  );
  const platform = new T.Group();
  carousel.add(platform);
  shape(
    platform,
    new T.CylinderGeometry(5.25, 5.25, 0.14, 48),
    "#f4dfb3",
    0,
    0.65,
  );
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const panel = box(
      platform,
      Math.cos(a) * 5.35,
      0.42,
      Math.sin(a) * 5.35,
      0.85,
      0.28,
      0.12,
      i % 2 ? "#edb3a2" : "#fff0cf",
    );
    panel.rotation.y = -a + Math.PI / 2;
  }
  shape(
    carousel,
    new T.CylinderGeometry(0.28, 0.4, 5.8, 12),
    "#d3ad61",
    0,
    3.4,
  );
  // Open canopy ribs and a small striped crown keep the horses and riders visible.
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    shape(
      carousel,
      new T.ConeGeometry(2.65, 1.65, 1, 1, false, angle, Math.PI / 6),
      i % 2 ? "#fff0d3" : "#d9867c",
      0,
      5.9,
    );
    beam(
      carousel,
      [Math.cos(angle) * 1.2, 5.65, Math.sin(angle) * 1.2],
      [Math.cos(angle) * 5.15, 4.8, Math.sin(angle) * 5.15],
      0.065,
      "#d5b577",
    );
    shape(
      carousel,
      new T.SphereGeometry(0.14, 8, 6),
      "#ffde8a",
      Math.cos(angle) * 5.2,
      4.8,
      Math.sin(angle) * 5.2,
    );
    const flag = shape(
      carousel,
      new T.ConeGeometry(0.32, 0.62, 3),
      i % 2 ? "#8cbbb5" : "#e4a491",
      Math.cos(angle) * 5.2,
      4.36,
      Math.sin(angle) * 5.2,
    );
    flag.rotation.z = Math.PI;
  }
  const rim = shape(
    carousel,
    new T.TorusGeometry(5.2, 0.09, 6, 48),
    "#d3ad61",
    0,
    4.8,
  );
  rim.rotation.x = Math.PI / 2;
  shape(carousel, new T.SphereGeometry(0.28, 12, 8), "#e5bd62", 0, 6.9);
  const horses = Array.from({ length: rides.carousel.seats }, (_, slot) => {
    const horse = new T.Group();
    carousel.add(horse);
    const color = ["#fff2d4", "#d9b095", "#f0c7c3"][slot % 3];
    const body = shape(horse, new T.SphereGeometry(0.6, 12, 8), color, 0, -0.4);
    body.scale.set(1.4, 0.65, 0.65);
    const neck = box(horse, 0.6, -0.04, 0, 0.3, 0.85, 0.34, color);
    neck.rotation.z = -0.3;
    const head = shape(
      horse,
      new T.SphereGeometry(0.29, 10, 6),
      color,
      0.78,
      0.26,
    );
    head.scale.set(1.5, 0.8, 0.75);
    for (const z of [-0.15, 0.15]) {
      shape(horse, new T.ConeGeometry(0.09, 0.3, 4), color, 0.65, 0.53, z);
      shape(
        horse,
        new T.SphereGeometry(0.035, 6, 4),
        "#4a4e43",
        0.82,
        0.34,
        z * 1.5,
      );
      for (const x of [-0.45, 0.4]) {
        const leg = box(horse, x, -0.86, z, 0.14, 0.65, 0.14, color);
        leg.rotation.z = x < 0 ? -0.15 : 0.22;
        box(horse, x, -1.17, z, 0.24, 0.13, 0.2, "#98775f");
      }
    }
    box(horse, -0.07, 0, 0, 0.6, 0.1, 0.65, slot % 2 ? "#7caaa5" : "#ce877d");
    const tail = box(horse, -0.83, -0.5, 0, 0.13, 0.65, 0.18, "#9e795c");
    tail.rotation.z = -0.45;
    beam(horse, [-0.12, -0.8, 0], [-0.12, 3.25, 0], 0.045, "#d6b772");
    return horse;
  });
  // Viking ship, swinging inside two stationary A-frames.
  const viking = new T.Group();
  viking.position.set(rides.viking.x, groundY, rides.viking.z);
  parent.add(viking);
  box(viking, 0, 0.07, 0, 20.2, 0.14, 6.7, "#d6ceb0");
  for (const z of [-2.8, 2.8]) {
    for (const x of [-5.5, 5.5])
      beam(viking, [x, 0, z], [0, 7.5, z], 0.22, "#79a6a5");
    shape(
      viking,
      new T.CylinderGeometry(0.5, 0.5, 0.7, 12),
      "#e6ba69",
      0,
      7,
      z,
    ).rotation.x = Math.PI / 2;
  }
  beam(viking, [0, 7, -3.2], [0, 7, 3.2], 0.2, "#dbb875");
  const pivot = new T.Group();
  pivot.position.y = rides.viking.pivotHeight;
  viking.add(pivot);
  const ship = new T.Group();
  ship.position.y = -5.8;
  pivot.add(ship);
  const hullShape = new T.Shape();
  [
    [-5.1, 1],
    [-4.6, -0.2],
    [-3.5, -0.75],
    [3.5, -0.75],
    [4.6, -0.2],
    [5.1, 1],
    [3.9, 0.45],
    [-3.9, 0.45],
  ].forEach(([x, y], i) =>
    i ? hullShape.lineTo(x, y) : hullShape.moveTo(x, y),
  );
  hullShape.closePath();
  shape(
    ship,
    new T.ExtrudeGeometry(hullShape, {
      depth: 3.1,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: 0.12,
      bevelThickness: 0.12,
    }),
    "#b98155",
    0,
    0,
    -1.55,
  );
  box(ship, 0, 0.32, 0, 7.9, 0.12, 2.9, "#e0be84");
  for (const z of [-1.65, 1.65]) {
    beam(pivot, [0, 0, z], [-4.2, -5.25, z], 0.12, "#d3ad61");
    beam(pivot, [0, 0, z], [4.2, -5.25, z], 0.12, "#d3ad61");
    box(ship, 0, 0.55, z, 7.9, 0.16, 0.17, "#f0d49d");
    for (let x = -3.6; x <= 3.6; x += 1.8) {
      const shield = shape(
        ship,
        new T.CylinderGeometry(0.36, 0.36, 0.12, 12),
        x % 3.6 === 0 ? "#7baeb0" : "#e6c16e",
        x,
        -0.05,
        z,
      );
      shield.rotation.x = Math.PI / 2;
    }
  }
  for (let slot = 0; slot < rides.viking.seats; slot++) {
    const x = ((slot % 4) - 1.5) * 1.8,
      z = slot < 4 ? -0.7 : 0.7;
    box(ship, x, 0.52, z, 1.25, 0.18, 0.8, "#92b6ae");
    box(ship, x, 0.95, z + (slot < 4 ? -0.4 : 0.4), 1.25, 0.8, 0.12, "#92b6ae");
    beam(
      ship,
      [x - 0.58, 0.9, z + (slot < 4 ? 0.35 : -0.35)],
      [x + 0.58, 0.9, z + (slot < 4 ? 0.35 : -0.35)],
      0.045,
      "#5c7c77",
    );
  }
  for (const x of [-5, 5]) {
    const prow = box(ship, x, 1, 0, 0.3, 1.1, 0.5, "#d8af6a");
    prow.rotation.z = x > 0 ? -0.35 : 0.35;
    shape(ship, new T.SphereGeometry(0.3, 8, 6), "#e6c987", x * 1.035, 1.55);
  }
  // Queue gates remain outside each mechanism's swept footprint.
  for (const r of [rides.carousel, rides.viking]) {
    const z = r.z + (r === rides.carousel ? 6.1 : 3.9);
    for (const x of [-3.6, 3.6]) {
      box(parent, r.x + x, groundY + 0.5, z, 0.13, 1, 0.13, "#bd9a69");
      shape(
        parent,
        new T.SphereGeometry(0.16, 8, 6),
        "#f1cd7b",
        r.x + x,
        groundY + 1.05,
        z,
      );
    }
  }
  return {
    tick(time: number) {
      platform.rotation.y = -rideCycle(time).rotation;
      horses.forEach((horse, slot) => {
        const pose = rideSeatPose("carousel", slot, time);
        horse.position.set(
          pose.x - rides.carousel.x,
          pose.y,
          pose.z - rides.carousel.z,
        );
        horse.rotation.y = pose.facing - Math.PI / 2;
      });
      pivot.rotation.z = rideCycle(time).swing;
    },
  };
}
