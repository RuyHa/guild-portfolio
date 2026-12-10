import * as T from "three";
import { sleighPose } from "./winter";

/** All motion follows the village clock, including pause/resume. No network assets. */
export function makeWinter(
  scene: T.Scene,
  groundY: number,
  snowmen: { x: number; z: number; scale: number; color: string }[],
) {
  const occluders: T.Mesh[] = [];
  const materials = new Map<string, T.MeshStandardMaterial>();
  function mesh(
    parent: T.Object3D,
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
          roughness: 0.85,
          flatShading: true,
        }),
      );
    const m = new T.Mesh(geometry, materials.get(color));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const ball = (
    p: T.Object3D,
    x: number,
    y: number,
    z: number,
    r: number,
    color: string,
  ) => mesh(p, new T.IcosahedronGeometry(r, 2), color, x, y, z);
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
  function rod(
    p: T.Object3D,
    from: number[],
    to: number[],
    r: number,
    color: string,
  ) {
    const a = new T.Vector3(...from),
      b = new T.Vector3(...to),
      delta = b.clone().sub(a);
    const m = mesh(p, new T.CylinderGeometry(r, r, delta.length(), 6), color);
    m.position.copy(a.add(b).multiplyScalar(0.5));
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
    return m;
  }
  function curve(
    p: T.Object3D,
    points: number[][],
    radius: number,
    color: string,
  ) {
    return mesh(
      p,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v))),
        20,
        radius,
        5,
        false,
      ),
      color,
    );
  }
  const snow = "#f6fcff",
    coal = "#344552",
    red = "#bb3549",
    gold = "#e4b76b";
  snowmen.forEach(({ x, z, scale, color }, i) => {
    const g = new T.Group();
    g.name = "winter-snowman";
    g.position.set(x, groundY, z);
    g.rotation.y = i % 2 ? 0.35 : -0.35;
    g.scale.setScalar(scale);
    scene.add(g);
    const drift = ball(g, 0, 0.04, 0, 1.55, snow);
    drift.scale.set(1, 0.14, 0.8);
    occluders.push(ball(g, 0, 0.85, 0, 1, snow));
    occluders.push(ball(g, 0, 1.96, 0, 0.76, snow));
    occluders.push(ball(g, 0, 2.92, 0, 0.58, snow));
    for (const xx of [-0.2, 0.2]) ball(g, xx, 3.03, 0.52, 0.065, coal);
    const nose = mesh(
      g,
      new T.ConeGeometry(0.12, 0.6, 8),
      "#ed9449",
      0,
      2.88,
      0.73,
    );
    nose.rotation.x = Math.PI / 2;
    for (const xx of [-0.22, -0.11, 0, 0.11, 0.22])
      ball(g, xx, 2.7 + Math.abs(xx) * 0.35, 0.51, 0.033, coal);
    for (const yy of [1.55, 1.95, 2.25]) ball(g, 0, yy, 0.73, 0.075, coal);
    mesh(g, new T.CylinderGeometry(0.7, 0.7, 0.13, 16), coal, 0, 3.4, 0);
    mesh(g, new T.CylinderGeometry(0.42, 0.46, 0.65, 12), coal, 0, 3.75, 0);
    mesh(g, new T.CylinderGeometry(0.46, 0.47, 0.16, 12), color, 0, 3.52, 0);
    const scarf = mesh(
      g,
      new T.TorusGeometry(0.51, 0.14, 6, 16),
      color,
      0,
      2.52,
      0,
    );
    scarf.rotation.x = Math.PI / 2;
    box(g, 0.27, 2.12, 0.72, 0.24, 0.85, 0.12, color).rotation.z = -0.12;
    for (const side of [-1, 1]) {
      rod(g, [side * 0.6, 2.12, 0], [side * 1.55, 2.6, 0.1], 0.055, "#796650");
      rod(
        g,
        [side * 1.25, 2.45, 0.08],
        [side * 1.32, 2.85, 0.08],
        0.045,
        "#796650",
      );
    }
  });

  const sleigh = new T.Group();
  sleigh.name = "santa-flying-sleigh";
  scene.add(sleigh);
  // Local +X is forward. Curled brass runners, deep red body and cream trim.
  for (const z of [-1, 1]) {
    curve(
      sleigh,
      [
        [-2.3, 0, z],
        [-1.8, -0.2, z],
        [1.7, -0.2, z],
        [2.5, 0.3, z],
        [2.45, 0.8, z],
        [2.1, 0.85, z],
      ],
      0.1,
      gold,
    );
    for (const x of [-1.4, 1.3])
      rod(sleigh, [x, 0, z], [x, 0.6, z], 0.09, gold);
    box(sleigh, 0, 1.05, z, 4.1, 0.9, 0.14, red);
    box(sleigh, 0, 1.53, z, 4.15, 0.12, 0.2, gold);
    for (const x of [-1.3, 0, 1.3]) ball(sleigh, x, 1.08, z * 1.1, 0.13, gold);
  }
  box(sleigh, 0, 0.6, 0, 4.1, 0.22, 2.1, red);
  box(sleigh, -1.97, 1.35, 0, 0.2, 1.45, 2.1, red);
  box(sleigh, -1.97, 2.1, 0, 0.25, 0.14, 2.2, gold);
  box(sleigh, 1.95, 1, 0, 0.2, 0.7, 2.1, red);
  box(sleigh, 0.35, 1.05, 0, 0.6, 0.5, 1.7, "#763546");
  const sack = ball(sleigh, -1.15, 1.6, 0, 0.88, "#b98b53");
  sack.scale.set(0.8, 1.15, 0.9);
  ball(sleigh, -1.1, 2.53, 0, 0.23, "#aa7e47");
  for (const [x, y, z, color] of [
    [-1.6, 1.15, 0.6, "#5d9e8e"],
    [-0.85, 1.15, -0.65, "#92b9d6"],
    [-1.5, 2.1, -0.4, "#dfaa66"],
  ] as const) {
    box(sleigh, x, y, z, 0.65, 0.65, 0.65, color);
    box(sleigh, x, y + 0.34, z, 0.14, 0.025, 0.68, snow);
    box(sleigh, x, y, z + 0.34, 0.14, 0.68, 0.025, snow);
  }
  // Santa's red coat, belt, beard, drooping hat and waving mitten.
  const santa = new T.Group();
  santa.position.set(0.55, 0.9, 0);
  sleigh.add(santa);
  const body = ball(santa, 0, 1, 0, 0.78, red);
  body.scale.set(0.8, 1, 0.85);
  mesh(santa, new T.CylinderGeometry(0.59, 0.64, 0.15, 12), snow, 0, 0.5, 0);
  mesh(santa, new T.CylinderGeometry(0.64, 0.66, 0.17, 12), coal, 0, 0.82, 0);
  box(santa, 0.65, 0.82, 0, 0.08, 0.26, 0.28, gold);
  for (const z of [-0.37, 0.37]) {
    box(santa, 0.65, 0.2, z, 0.65, 0.32, 0.32, coal);
    ball(santa, 0.05, 1.74, z * 0.8, 0.3, snow);
  }
  ball(santa, 0.1, 1.96, 0, 0.51, "#f0c6aa");
  for (const z of [-0.19, 0.19]) ball(santa, 0.55, 2.03, z, 0.047, coal);
  ball(santa, 0.64, 1.91, 0, 0.12, "#e2a78c");
  const beard = ball(santa, 0.44, 1.62, 0, 0.43, snow);
  beard.scale.set(0.8, 1.1, 1);
  mesh(santa, new T.CylinderGeometry(0.53, 0.53, 0.18, 12), snow, 0.1, 2.34, 0);
  const hat = mesh(
    santa,
    new T.ConeGeometry(0.5, 0.85, 12),
    red,
    -0.02,
    2.78,
    0,
  );
  hat.rotation.z = 0.3;
  ball(santa, -0.2, 3.16, 0, 0.2, snow);
  rod(santa, [0.1, 1.35, -0.52], [0.85, 1.2, -0.65], 0.19, red);
  ball(santa, 0.88, 1.2, -0.65, 0.2, snow);
  const arm = new T.Group();
  arm.position.set(0, 1.5, 0.58);
  santa.add(arm);
  rod(arm, [0, 0, 0], [0.1, 0.72, 0.3], 0.18, red);
  ball(arm, 0.1, 0.8, 0.34, 0.23, snow);

  const deerLegs: { leg: T.Group; phase: number }[] = [];
  for (const x of [5.5, 9])
    for (const z of [-1.25, 1.25]) {
      const deer = new T.Group();
      deer.position.set(x, 0.45, z);
      sleigh.add(deer);
      const torso = ball(deer, 0, 0.9, 0, 0.73, "#ae8056");
      torso.scale.set(1.4, 0.75, 0.6);
      rod(deer, [0.65, 0.95, 0], [1, 1.8, 0], 0.28, "#ae8056");
      const head = ball(deer, 1.12, 1.9, 0, 0.4, "#bd9165");
      head.scale.set(1.35, 0.85, 0.75);
      ball(deer, 1.65, 1.86, 0, 0.15, x === 9 ? red : coal);
      for (const side of [-1, 1]) {
        ball(deer, 1.27, 2.04, side * 0.27, 0.047, coal);
        const ear = ball(deer, 0.83, 2.12, side * 0.37, 0.21, "#bd9165");
        ear.scale.set(0.6, 0.5, 1.5);
        rod(
          deer,
          [0.88, 2.18, side * 0.19],
          [0.65, 2.9, side * 0.37],
          0.045,
          "#735b48",
        );
        rod(
          deer,
          [0.73, 2.6, side * 0.3],
          [1.02, 2.8, side * 0.5],
          0.04,
          "#735b48",
        );
        rod(
          deer,
          [0.73, 2.6, side * 0.3],
          [0.4, 2.74, side * 0.45],
          0.04,
          "#735b48",
        );
        for (const fore of [-1, 1]) {
          const leg = new T.Group();
          leg.position.set(fore * 0.58, 0.65, side * 0.28);
          deer.add(leg);
          rod(leg, [0, 0, 0], [-0.1, -0.65, 0], 0.075, "#ae8056");
          box(leg, -0.05, -0.68, 0, 0.26, 0.16, 0.18, coal);
          deerLegs.push({ leg, phase: x + side + fore * Math.PI });
        }
      }
      mesh(
        deer,
        new T.TorusGeometry(0.32, 0.055, 5, 12),
        red,
        0.82,
        1.3,
        0,
      ).rotation.y = Math.PI / 2;
      ball(deer, 1.08, 1.22, 0, 0.095, gold);
    }
  for (const z of [-1.25, 1.25])
    curve(
      sleigh,
      [
        [1.5, 1.65, z * 0.65],
        [3.5, 0.9, z],
        [5.9, 1.7, z],
        [9.7, 1.7, z],
      ],
      0.035,
      gold,
    );

  // A single GPU particle draw: fixed buffers, soft circles, no per-frame DOM or allocations.
  const count = 3000,
    positions = new Float32Array(count * 3),
    seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const hash = (n: number) => {
      const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    positions.set(
      [
        (hash(i * 3) - 0.5) * 170,
        hash(i * 3 + 1) * 44,
        (hash(i * 3 + 2) - 0.5) * 160 + 5,
      ],
      i * 3,
    );
    seeds[i] = hash(i + 99);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
  geometry.setAttribute("seed", new T.BufferAttribute(seeds, 1));
  const uniforms = { time: { value: 0 } };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float time; attribute float seed; varying float alpha;
      void main() {
        vec3 p=position;
        p.y=2.5+mod(position.y-time*(1.3+seed*.9),44.);
        p.x+=sin(time*.35+seed*60.+p.y*.12)*(1.+seed);
        p.z+=cos(time*.22+seed*40.)*.8;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((180.+seed*140.)/max(1.,-mv.z),1.7,5.0);
        alpha=.55+seed*.3;
      }`,
    fragmentShader: `varying float alpha; void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(.96,.99,1.,(1.-smoothstep(.12,.5,d))*alpha);}`,
  });
  const flakes = new T.Points(geometry, material);
  flakes.name = "winter-snowfall";
  flakes.frustumCulled = false;
  scene.add(flakes);
  return {
    occluders,
    tick(time: number) {
      uniforms.time.value = time;
      const pose = sleighPose(time);
      sleigh.position.set(pose.x, pose.y, pose.z);
      sleigh.rotation.set(
        pose.bank,
        pose.heading,
        Math.sin(time * 0.6) * 0.035,
        "YXZ",
      );
      arm.rotation.x = Math.sin(time * 3) * 0.28;
      deerLegs.forEach(({ leg, phase }) => {
        leg.rotation.z = Math.sin(time * 4 + phase) * 0.42;
      });
    },
  };
}
