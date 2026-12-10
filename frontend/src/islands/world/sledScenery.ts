import * as T from "three";
import { sledHill, sledPose, sledSurface } from "./sledding";
import type { World } from "./simulation";

export function makeSledPark(scene: T.Scene, groundY: number) {
  const materials = new Map<string, T.MeshStandardMaterial>();
  const occluders: T.Mesh[] = [];
  function mesh(
    p: T.Object3D,
    geometry: T.BufferGeometry,
    color: string,
    x = 0,
    y = 0,
    z = 0,
  ) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({ color, roughness: 1, flatShading: true }),
      );
    const m = new T.Mesh(geometry, materials.get(color));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    p.add(m);
    return m;
  }
  const box = (
    p: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
  ) => mesh(p, new T.BoxGeometry(w, h, d), color, x, y, z);
  const root = new T.Group();
  scene.add(root);
  root.name = "snow-sledding-park";
  for (const [rx, h, y, color] of [
    [12.4, 3, 0.2, "#a9bec6"],
    [12.8, 0.5, 1.9, "#d4e4e9"],
    [12.2, 0.22, 2.2, "#e8f2f5"],
  ] as const) {
    const base = mesh(
      root,
      new T.CylinderGeometry(rx, rx * 0.97, h, 48),
      color,
      0,
      y,
      sledHill.z,
    );
    base.scale.z = sledHill.radiusZ / sledHill.radiusX;
  }
  // Continuous snow profile with a flat summit and a gently flattened runout.
  const vertices: number[] = [];
  const triangle = (...points: number[][]) =>
    points.forEach((p) => vertices.push(...p));
  for (let i = 0; i < 48; i++) {
    const za = -39 + (i * 25) / 48,
      zb = -39 + ((i + 1) * 25) / 48;
    const ya = groundY + sledSurface(za).y + 0.02,
      yb = groundY + sledSurface(zb).y + 0.02;
    triangle([-6, ya, za], [-6, yb, zb], [6, ya, za]);
    triangle([6, ya, za], [-6, yb, zb], [6, yb, zb]);
    for (const side of [-1, 1]) {
      const x = side * 6;
      if (side > 0) {
        triangle([x, ya, za], [x, yb, zb], [x, groundY, za]);
        triangle([x, groundY, za], [x, yb, zb], [x, groundY, zb]);
      } else {
        triangle([x, ya, za], [x, groundY, za], [x, yb, zb]);
        triangle([x, groundY, za], [x, groundY, zb], [x, yb, zb]);
      }
    }
  }
  triangle([-6, groundY, -39], [-6, groundY + 7.02, -39], [6, groundY, -39]);
  triangle(
    [6, groundY, -39],
    [-6, groundY + 7.02, -39],
    [6, groundY + 7.02, -39],
  );
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  occluders.push(mesh(root, geo, "#f5fbff"));
  // Thin blue tracks and snow banks make the three lanes readable at a distance.
  for (const x of [-5.5, -1.75, 1.75, 5.5]) {
    const points = Array.from({ length: 37 }, (_, i) => {
      const z = -38 + (i * 23) / 36;
      return new T.Vector3(x, groundY + sledSurface(z).y + 0.13, z);
    });
    mesh(
      root,
      new T.TubeGeometry(new T.CatmullRomCurve3(points), 36, 0.12, 5, false),
      "#cfE5ef",
    );
  }
  const colors = ["#ce6471", "#609eb8", "#d4ad58"];
  for (let lane = 0; lane < 3; lane++) {
    const x = sledHill.lanes[lane],
      y = groundY + 7;
    for (const dx of [-1.3, 1.3])
      box(root, x + dx, y + 1.1, -37.5, 0.1, 2.2, 0.1, colors[lane]);
    box(root, x, y + 2.15, -37.5, 2.7, 0.22, 0.16, colors[lane]);
    // Cushioned stopping area, beyond the runout and away from the music stage.
    box(root, x, groundY + 0.18, -13.9, 2.5, 0.36, 0.45, colors[lane]);
  }
  // Stair approach and summit walkway stay outside the sliding lanes.
  for (let i = 0; i < 29; i++) {
    const z = -17 - i * 0.72,
      h = sledSurface(z).y;
    box(
      root,
      sledHill.stairX,
      groundY + h / 2,
      z,
      1.9,
      Math.max(0.08, h),
      0.73,
      "#c9dce5",
    );
    box(
      root,
      sledHill.stairX,
      groundY + h + 0.04,
      z,
      1.92,
      0.08,
      0.74,
      "#f5fbff",
    );
    if (i % 3 === 0)
      for (const side of [-1, 1])
        box(
          root,
          sledHill.stairX + side * 1.02,
          groundY + h + 0.6,
          z,
          0.11,
          1.2,
          0.11,
          "#a99172",
        );
  }
  box(root, 7.2, groundY + 6.9, -37.5, 2.6, 0.2, 2.2, "#e7f2f8");
  for (const side of [-1, 1]) {
    const pts = Array.from({ length: 29 }, (_, i) => {
      const z = -17 - i * 0.72;
      return new T.Vector3(
        sledHill.stairX + side * 1.02,
        groundY + sledSurface(z).y + 1.1,
        z,
      );
    });
    mesh(
      root,
      new T.TubeGeometry(new T.CatmullRomCurve3(pts), 28, 0.045, 4, false),
      "#b9a68d",
    );
  }
  for (const x of [-6.4, 6.4])
    for (let i = 0; i < 12; i++) {
      const z = -38 + i * 1.9,
        y = groundY + sledSurface(z).y;
      box(root, x, y + 0.65, z, 0.1, 1.3, 0.1, "#b9a68d");
      if (i < 11) {
        const a = new T.Vector3(x, y + 1.15, z),
          b = new T.Vector3(
            x,
            groundY + sledSurface(z + 1.9).y + 1.15,
            z + 1.9,
          );
        mesh(
          root,
          new T.TubeGeometry(new T.LineCurve3(a, b), 1, 0.035, 4, false),
          "#b9a68d",
        );
      }
    }
  // A little chalet at the left entrance; its location is outside the traffic lanes.
  const hut = new T.Group();
  hut.position.set(-8, groundY, -22);
  root.add(hut);
  box(hut, 0, 1, 0, 2.5, 2, 2, "#be9a79");
  const roof = mesh(
    hut,
    new T.ConeGeometry(2.2, 1.2, 4),
    "#f4fbff",
    0,
    2.55,
    0,
  );
  roof.rotation.y = Math.PI / 4;
  box(hut, 0, 1.2, 1.02, 1.5, 0.8, 0.06, "#739ba9");
  box(hut, 0, 0.65, 1.4, 2, 0.15, 0.8, "#e1c69d");
  occluders.push(
    ...hut.children.filter((o): o is T.Mesh => o instanceof T.Mesh),
  );

  function sled(color: string) {
    const g = new T.Group();
    root.add(g);
    for (const x of [-0.43, 0.43]) {
      const pts = [
        [x, 0.08, -0.75],
        [x, 0.05, 0.65],
        [x, 0.23, 1],
        [x, 0.38, 0.92],
      ].map((p) => new T.Vector3(...p));
      mesh(
        g,
        new T.TubeGeometry(new T.CatmullRomCurve3(pts), 12, 0.055, 5, false),
        "#a27952",
      );
      for (const z of [-0.5, 0.5])
        box(g, x, 0.2, z, 0.07, 0.3, 0.07, "#b89a6b");
    }
    for (const x of [-0.35, 0, 0.35]) box(g, x, 0.33, 0, 0.3, 0.12, 1.4, color);
    box(g, 0, 0.56, -0.65, 0.9, 0.38, 0.09, color);
    return g;
  }
  const sleds = colors.map(sled);
  return {
    occluders,
    tick(world: World) {
      sleds.forEach((g, slot) => {
        const worker = world.agents.find(
          (a) => a.action === "sled" && a.site === `광장-sled-${slot}`,
        );
        if (!worker) {
          g.position.set(sledHill.lanes[slot], groundY + 7, -36);
          g.rotation.set(0, 0, 0);
          return;
        }
        const p = sledPose(
          slot,
          world.time,
          worker.sledStartedAt ?? world.time,
        );
        g.position.set(
          p.x + (p.seated ? 0 : 0.65),
          groundY + p.surfaceY,
          p.z + (p.seated ? 0 : 0.7),
        );
        g.rotation.set(p.seated ? p.pitch : 0, p.seated ? 0 : p.facing, 0);
      });
    },
  };
}
