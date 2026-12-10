import { sledHill, sledPose, sledStageNames } from "./world/sledding";
import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Guild } from "../lib/domain";
import type { IslandDestination } from "../lib/islands";
import { mountPortrait } from "./portrait";
import { defaultDecor, titleColors, type IslandDecor } from "./decor";
import {
  actionNames,
  activitySites,
  activityPose,
  centers,
  plazaIsland,
  createWorld,
  stepWorld,
  setMiningWorkers,
  type Resident,
} from "./world/simulation";
import { mineIsland, miningPose, miningLine } from "./world/mining";
import { makeScenery, groundY } from "./world/scenery";
import { isRide, passengerPose, rideCycle } from "./world/rides";
import { dialogueSeed, villageSpeech } from "./world/dialogue";

type Control = {
  focus: (guild: IslandDestination) => void;
  zoom: (factor: number) => void;
  reset: () => void;
  overview: () => void;
};
export default function VillageWorld({
  residents,
  decor = defaultDecor,
  visitKey,
  guild,
  paused,
  onSelect,
  onList,
  onVisit,
}: {
  residents: Resident[];
  decor?: IslandDecor;
  visitKey: number;
  guild: IslandDestination;
  paused: boolean;
  onSelect: (id: string, guild: Guild) => void;
  onList: () => void;
  onVisit: (guild: Guild | "통합") => void;
}) {
  const container = useRef<HTMLDivElement>(null),
    api = useRef<Control | null>(null);
  const settings = useRef({ guild, paused, onSelect, onVisit, decor });
  const [error, setError] = useState(""),
    [ready, setReady] = useState(false),
    [names, setNames] = useState(true);
  const namesRef = useRef(true),
    status = useRef<HTMLSpanElement>(null),
    eventText = useRef<HTMLSpanElement>(null);
  const [notice, setNotice] = useState("");
  const [tour, setTour] = useState(false);
  const tourRef = useRef(false);
  const rosterKey = residents
    .map((r) => `${r.id}:${r.name}:${r.guild}`)
    .sort()
    .join("|");
  useEffect(() => {
    settings.current = { guild, paused, onSelect, onVisit, decor };
  }, [guild, paused, onSelect, onVisit, decor]);
  useEffect(() => {
    api.current?.focus(guild);
  }, [guild, visitKey]);
  useEffect(() => {
    namesRef.current = names;
  }, [names]);
  useEffect(() => {
    tourRef.current = tour;
  }, [tour]);
  useEffect(() => {
    const host = container.current!;
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setError(
        "이 브라우저에서 3D 그래픽을 시작하지 못했습니다. WebGL 2를 지원하는 브라우저에서 다시 열어주세요.",
      );
      return;
    }
    setReady(true);
    setError("");
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.setAttribute(
      "aria-label",
      "눈 내리는 3D 섬 마을. 눈사람, 눈썰매장과 하늘을 나는 산타 썰매. 드래그로 회전, 스크롤로 확대.",
    );
    renderer.domElement.tabIndex = 0;
    host.appendChild(renderer.domElement);
    const scenery = makeScenery(),
      world = createWorld(residents);
    const camera = new T.PerspectiveCamera(42, 1, 0.3, 800);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 17;
    controls.maxDistance = 450;
    controls.minPolarAngle = 0.3;
    controls.maxPolarAngle = 1.35;
    controls.maxTargetRadius = 90;
    controls.autoRotateSpeed = 0.25;
    controls.listenToKeyEvents(renderer.domElement);
    const layer = document.createElement("div");
    layer.className = "world-actors";
    host.appendChild(layer);
    let width = 1,
      height = 1,
      frame = 0,
      renderTick = 0,
      previous = performance.now(),
      running = true,
      visible = true,
      disposed = false,
      fly = 1;
    let focus = settings.current.guild;
    const targetPosition = new T.Vector3(),
      targetLook = new T.Vector3();
    function focusOn(g: IslandDestination, immediate = false) {
      focus = g;
      const mobile = width < 560;
      if (g === "광산") {
        targetLook.set(mineIsland.x, 2, mineIsland.z);
        targetPosition.set(
          mineIsland.x + 16,
          mobile ? 36 : 26,
          mineIsland.z + (mobile ? 45 : 33),
        );
      } else if (g === "통합") {
        targetLook.set(0, 2, 0);
        targetPosition.set(
          mobile ? 55 : 35,
          mobile ? 85 : 57,
          mobile ? 108 : 72,
        );
      } else {
        const c = centers[g];
        targetLook.set(c.x, 2, c.z);
        targetPosition.set(
          c.x + (mobile ? 30 : 25),
          mobile ? 42 : 34,
          c.z + (mobile ? 47 : 39),
        );
      }
      if (immediate) {
        camera.position.copy(targetPosition);
        controls.target.copy(targetLook);
        fly = 0;
      } else fly = 1;
    }
    function resize() {
      width = host.clientWidth;
      height = host.clientHeight;
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }
    resize();
    focusOn(focus, true);
    controls.update();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    const visibility = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
    });
    visibility.observe(host);
    const stopFly = () => {
      fly = 0;
    };
    controls.addEventListener("start", stopFly);
    api.current = {
      focus: (g) => focusOn(g),
      reset: () => focusOn(settings.current.guild),
      overview: () => {
        targetLook.set(0, 1, 7);
        targetPosition.set(0, width < 560 ? 290 : 190, width < 560 ? 220 : 145);
        fly = 1;
        focus = "통합";
      },
      zoom: (factor) => {
        fly = 0;
        const offset = camera.position
          .clone()
          .sub(controls.target)
          .multiplyScalar(factor);
        offset.clampLength(controls.minDistance, controls.maxDistance);
        camera.position.copy(controls.target).add(offset);
      },
    };
    const circle = new T.CircleGeometry(0.62, 16),
      shadowMaterial = new T.MeshBasicMaterial({
        color: "#40583c",
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      });
    const raycaster = new T.Raycaster(),
      projected = new T.Vector3(),
      head = new T.Vector3(),
      direction = new T.Vector3();
    const actors = world.agents.map((a) => {
      const el = document.createElement("button");
      el.className = "world-resident";
      el.type = "button";
      el.dataset.memberId = a.id;
      const bubble = document.createElement("span");
      bubble.className = "world-bubble";
      bubble.setAttribute("aria-hidden", "true");
      const img = document.createElement("img");
      const sprite = document.createElement("span");
      sprite.className = "world-portrait-wrap";
      sprite.append(img);
      const releasePortrait = mountPortrait(img, a.name);
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      img.draggable = false;
      img.onerror = () => {
        img.style.display = "none";
        const fallback = document.createElement("span");
        fallback.className = "world-avatar-fallback";
        fallback.textContent = a.name.slice(0, 1);
        sprite.append(fallback);
      };
      const name = document.createElement("strong");
      name.textContent = a.name;
      const activity = document.createElement("small");
      activity.className = "world-action";
      const title = document.createElement("span");
      title.className = "world-title";
      el.append(sprite, name, title, activity, bubble);
      layer.append(el);
      el.onclick = () => settings.current.onSelect(a.id, a.guild);
      const shadow = new T.Mesh(circle, shadowMaterial);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = groundY + 0.04;
      scenery.scene.add(shadow);
      const fishing = new T.Group();
      scenery.scene.add(fishing);
      fishing.visible = false;
      const rodMaterial = new T.LineBasicMaterial({ color: "#746044" }),
        lineMaterial = new T.LineBasicMaterial({
          color: "#f9f1cd",
          transparent: true,
          opacity: 0.7,
        });
      const rodGeometry = new T.BufferGeometry().setFromPoints([
        new T.Vector3(0.2, 0.8, 0),
        new T.Vector3(0.3, 2.6, 2.7),
      ]);
      const lineGeometry = new T.BufferGeometry().setFromPoints([
        new T.Vector3(0.3, 2.6, 2.7),
        new T.Vector3(0.4, -2, 5.3),
      ]);
      fishing.add(
        new T.Line(rodGeometry, rodMaterial),
        new T.Line(lineGeometry, lineMaterial),
      );
      return {
        agent: a,
        speechSeed: dialogueSeed(a.id),
        el,
        img,
        sprite,
        title,
        releasePortrait,
        name,
        activity,
        bubble,
        shadow,
        fishing,
        rodGeometry,
        lineGeometry,
        rodMaterial,
        lineMaterial,
        scenePortrait: null as T.Sprite | null,
        occluded: false,
      };
    });
    const signs = (Object.keys(centers) as Guild[]).map((g) => {
      const el = document.createElement("button");
      el.className = "world-island-sign world-island-tag";
      el.textContent = `${g} 마을 ↗`;
      el.onclick = () => settings.current.onVisit(g);
      layer.append(el);
      return { el, g };
    });
    const statueLabel = document.createElement("span");
    statueLabel.className = "world-place-label world-statue-label";
    layer.append(statueLabel);
    const mineLabel = document.createElement("span");
    mineLabel.className = "world-place-label world-island-tag";
    mineLabel.textContent = "광산 · 쉬는 중";
    layer.append(mineLabel);
    const tagPoint = new T.Vector3();
    const tagRim = Array.from({ length: 32 }, (_, i) => ({
      x: Math.cos((i * Math.PI) / 16),
      z: Math.sin((i * Math.PI) / 16),
    }));
    const islandFootprints = [
      { x: sledHill.x, z: sledHill.z, rx: 12.8, rz: 19.2 },
      ...Object.values(centers).map((c) => ({
        ...c,
        rx: 19.2,
        rz: 19.2 * 0.78,
      })),
      {
        x: 0,
        z: 0,
        rx: plazaIsland.radiusX + 2.1,
        rz:
          ((plazaIsland.radiusX + 2.1) * plazaIsland.radiusZ) /
          plazaIsland.radiusX,
      },
      {
        ...mineIsland,
        rx: 12.1,
        rz: (12.1 * mineIsland.radiusZ) / mineIsland.radiusX,
      },
    ];
    function placeIslandTag(
      el: HTMLElement,
      x: number,
      z: number,
      radiusX: number,
      radiusZ: number,
    ) {
      // Anchor below the visible cliff silhouette in screen space, regardless of
      // camera orbit or zoom. Never clamp an off-screen label back over the island.
      tagPoint.set(x, 0, z).project(camera);
      const screenX = (tagPoint.x * 0.5 + 0.5) * width;
      const inFront = tagPoint.z > -1 && tagPoint.z < 1;
      let bottom = -Infinity;
      for (const p of tagRim)
        for (const y of [-1.35, groundY]) {
          tagPoint.set(x + p.x * radiusX, y, z + p.z * radiusZ).project(camera);
          if (tagPoint.z > -1 && tagPoint.z < 1)
            bottom = Math.max(bottom, (-tagPoint.y * 0.5 + 0.5) * height);
        }
      const top = bottom + 12;
      const coversAnotherIsland = islandFootprints.some((other) => {
        if (other.x === x && other.z === z) return false;
        let left = Infinity,
          right = -Infinity,
          upper = Infinity,
          lower = -Infinity;
        for (const p of tagRim) {
          tagPoint
            .set(other.x + p.x * other.rx, groundY, other.z + p.z * other.rz)
            .project(camera);
          if (tagPoint.z <= -1 || tagPoint.z >= 1) continue;
          const px = (tagPoint.x * 0.5 + 0.5) * width,
            py = (-tagPoint.y * 0.5 + 0.5) * height;
          left = Math.min(left, px);
          right = Math.max(right, px);
          upper = Math.min(upper, py);
          lower = Math.max(lower, py);
        }
        return (
          screenX + 55 > left &&
          screenX - 55 < right &&
          top + 28 > upper &&
          top < lower
        );
      });
      el.style.transform = `translate(${screenX}px,${top}px) translateX(-50%)`;
      el.style.display =
        focus === "통합" &&
        inFront &&
        !coversAnotherIsland &&
        screenX > 60 &&
        screenX < width - 60 &&
        top > 0 &&
        top < height - 44
          ? ""
          : "none";
    }
    const contextLost = (event: Event) => {
      event.preventDefault();
      running = false;
      setError("3D 그래픽 연결이 중단됐습니다. 화면을 새로고침해 주세요.");
    };
    renderer.domElement.addEventListener("webglcontextlost", contextLost);
    let custodyKey = "";
    function render(now: number) {
      if (disposed) return;
      frame = requestAnimationFrame(render);
      const dt = Math.min(0.05, (now - previous) / 1000);
      previous = now;
      if (!running || !visible || document.hidden) return;
      renderTick++;
      const stopped = settings.current.paused;
      const nextCustody = JSON.stringify(settings.current.decor.prisoners);
      if (nextCustody !== custodyKey) {
        setMiningWorkers(world, settings.current.decor.prisoners);
        custodyKey = nextCustody;
      }
      stepWorld(world, dt, stopped);
      scenery.tick(world.time, world, settings.current.decor.statue);
      if (fly > 0) {
        const f = 1 - Math.exp(-dt * 4);
        camera.position.lerp(targetPosition, f);
        controls.target.lerp(targetLook, f);
        if (camera.position.distanceTo(targetPosition) < 0.03) fly = 0;
      }
      controls.autoRotate = tourRef.current && !fly;
      controls.update(dt);
      for (const g of Object.keys(centers) as Guild[]) {
        const b = world.balls[g];
        scenery.balls[g].position.set(
          b.x,
          groundY + 0.48 + Math.abs(Math.sin(world.time * 4)) * 0.04,
          b.z,
        );
        scenery.balls[g].rotation.x = b.z;
        scenery.balls[g].rotation.z = -b.x;
      }
      scenery.scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      const projectionScale =
        height / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)));
      const counts = Object.fromEntries(
        Object.keys(actionNames).map((a) => [a, 0]),
      );
      for (const actor of actors) {
        const a = actor.agent,
          site = activitySites.find((s) => s.id === a.site),
          sledding =
            a.action === "sled"
              ? sledPose(
                  site?.rideSlot ?? 0,
                  world.time,
                  a.sledStartedAt ?? world.time,
                )
              : null,
          pose =
            sledding ??
            (site && isRide(a.action)
              ? passengerPose(
                  a.action,
                  site.rideSlot ?? 0,
                  world.time,
                  a.rideBoardedAt ?? world.time,
                )
              : site && a.action === site.action && a.action !== "play"
                ? activityPose(site, world.time)
                : { x: a.x, z: a.z, y: 0, tilt: 0 }),
          moving =
            a.action === "walk" ||
            a.action === "play" ||
            (a.action === "mine" &&
              miningPose(a.mineSlot ?? 0, world.time).stage !== "strike");
        const bob = stopped
          ? 0
          : a.action === "dance"
            ? Math.abs(Math.sin(world.time * 6 + a.phase)) * 0.38
            : moving
              ? Math.abs(Math.sin(world.time * 9 + a.phase)) * 0.12
              : 0;
        const sitting = a.action === "rest" ? -0.25 : 0;
        // Full PNG texture, without a crop: 3D tools and ore can overlap it naturally.
        if (
          (a.action === "mine" || a.action === "sled" || isRide(a.action)) &&
          !actor.scenePortrait &&
          actor.img.dataset.normalized
        ) {
          const texture = new T.Texture(actor.img);
          texture.colorSpace = T.SRGBColorSpace;
          texture.magFilter = T.NearestFilter;
          texture.needsUpdate = true;
          actor.scenePortrait = new T.Sprite(
            new T.SpriteMaterial({
              map: texture,
              transparent: true,
              depthWrite: false,
              alphaTest: 0.08,
            }),
          );
          actor.scenePortrait.center.set(
            (40 - parseFloat(actor.img.style.left)) /
              parseFloat(actor.img.style.width),
            1 -
              (80 - parseFloat(actor.img.style.top)) /
                parseFloat(actor.img.style.height),
          );
          actor.scenePortrait.scale.set(
            (parseFloat(actor.img.style.width) * 2.8) / 80,
            (parseFloat(actor.img.style.height) * 2.8) / 80,
            1,
          );
          scenery.scene.add(actor.scenePortrait);
        }
        if (actor.scenePortrait) {
          actor.scenePortrait.visible =
            a.action === "mine" || a.action === "sled" || isRide(a.action);
          actor.scenePortrait.position.set(
            pose.x,
            groundY + pose.y + bob,
            pose.z,
          );
          actor.scenePortrait.material.rotation =
            a.action === "mine"
              ? miningPose(a.mineSlot ?? 0, world.time).tilt
              : pose.tilt;
        }
        actor.img.style.opacity =
          (a.action === "mine" || a.action === "sled" || isRide(a.action)) &&
          actor.scenePortrait
            ? "0"
            : "1";
        head.set(pose.x, groundY + pose.y + 1.5, pose.z);
        const distance = camera.position.distanceTo(head);
        projected
          .set(pose.x, groundY + pose.y + bob + sitting, pose.z)
          .project(camera);
        const screenX = (projected.x * 0.5 + 0.5) * width,
          screenY = (-projected.y * 0.5 + 0.5) * height;
        const scale = Math.min(1.55, (projectionScale * 2.8) / distance / 80);
        const inView =
          projected.z < 1 &&
          projected.z > -1 &&
          screenX > -80 &&
          screenX < width + 80 &&
          screenY > -80 &&
          screenY < height + 100;
        if (inView && (renderTick + Math.floor(a.phase * 10)) % 3 === 0) {
          direction.copy(head).sub(camera.position);
          const length = direction.length();
          raycaster.set(camera.position, direction.normalize());
          raycaster.far = length - 0.3;
          actor.occluded =
            raycaster.intersectObjects(scenery.occluders, false).length > 0;
        }
        const shown = inView && !actor.occluded;
        actor.el.style.display = shown ? "" : "none";
        actor.shadow.position.set(
          pose.x,
          groundY + (sledding?.surfaceY ?? 0) + 0.04,
          pose.z,
        );
        actor.shadow.scale.setScalar(0.6 - bob * 0.25);
        actor.fishing.visible = a.action === "fish";
        actor.fishing.position.set(a.x, groundY, a.z);
        if (!shown) continue;
        actor.el.style.transform = `translate(${screenX}px,${screenY}px) translate(-50%,-100%) scale(${scale})`;
        actor.el.style.zIndex = String(
          Math.max(1, Math.round(2000 - distance * 5)),
        );
        actor.el.dataset.action = a.action;
        actor.el.dataset.guild = a.guild;
        actor.el.dataset.destination = a.destination;
        actor.el.dataset.site = a.site ?? "";
        const mining =
          a.action === "mine" ? miningPose(a.mineSlot ?? 0, world.time) : null;
        const state = sledding
          ? sledStageNames[sledding.stage]
          : mining
            ? mining.stage === "strike"
              ? "광석 캐는 중"
              : mining.stage === "unload"
                ? "광석 내려놓는 중"
                : mining.stage === "return"
                  ? "작업대로 돌아가는 중"
                  : "광석 운반 중"
            : a.action === "queue"
              ? `${a.nextAction === "carousel" ? "회전목마" : "바이킹"} 줄 서는 중`
              : actionNames[a.action];
        actor.el.dataset.stage =
          sledding?.stage ??
          mining?.stage ??
          (a.action === "queue"
            ? "queue"
            : isRide(a.action)
              ? rideCycle(world.time).unloading
                ? "exiting"
                : world.time - (a.rideBoardedAt ?? 0) < 2.4
                  ? "boarding"
                  : "riding"
              : "");
        actor.el.setAttribute(
          "aria-label",
          `${a.name}, ${a.guild}, ${state}. 상세 보기`,
        );
        const cameraAngle = Math.atan2(
          camera.position.x - head.x,
          camera.position.z - head.z,
        );
        const flip = Math.sin(a.facing - cameraAngle) < 0 ? -1 : 1;
        actor.sprite.style.transform = `scaleX(${flip}) rotate(${["dance", "music", "garden"].includes(a.action) && !stopped ? Math.sin(world.time * 6 + a.phase) * 7 : mining ? mining.tilt * 50 : 0}deg)`;
        actor.name.style.display =
          namesRef.current && scale > 0.43 ? "" : "none";
        const imageTop = parseFloat(actor.img.style.top) || 0;
        const imageHeight = parseFloat(actor.img.style.height) || 80;
        const nameTop = Math.max(82, imageTop + imageHeight + 4);
        actor.name.style.top = `${nameTop}px`;
        actor.title.style.top = `${nameTop + 22}px`;
        actor.bubble.style.bottom = `${80 - imageTop + 8}px`;
        const title = settings.current.decor.titles[a.id];
        actor.title.textContent = title?.text ?? "";
        actor.title.style.color = titleColors[title?.color ?? "gold"];
        actor.title.style.display =
          title && namesRef.current && scale > 0.43 ? "" : "none";
        actor.activity.style.top = `${nameTop + (title && namesRef.current ? 44 : 23)}px`;
        actor.activity.textContent = state;
        actor.activity.style.display = scale > 0.62 ? "" : "none";
        const speech =
          a.action === "mine"
            ? { text: miningLine(world.time, a.mineSlot ?? 0), visible: true }
            : villageSpeech(a.action, actor.speechSeed, world.time);
        if (actor.bubble.textContent !== speech.text)
          actor.bubble.textContent = speech.text;
        actor.bubble.style.display =
          speech.visible && (a.action === "mine" || scale > 0.55) ? "" : "none";
        counts[a.action]++;
      }
      for (const { el, g } of signs) {
        const c = centers[g];
        placeIslandTag(el, c.x, c.z, 19.2, 19.2 * 0.78);
      }
      mineLabel.textContent = settings.current.decor.prisoners.length
        ? `광산 · 작업 중 ${settings.current.decor.prisoners.length}명`
        : "광산 · 쉬는 중";
      placeIslandTag(
        mineLabel,
        mineIsland.x,
        mineIsland.z,
        12.1,
        (12.1 * mineIsland.radiusZ) / mineIsland.radiusX,
      );
      const statue = settings.current.decor.statue;
      const honoree = residents.find((r) => r.id === statue.honoreeId);
      statueLabel.textContent =
        statue.label + (honoree ? ` · ${honoree.name}` : "");
      projected.set(0, groundY + 1.1, 2.7).project(camera);
      statueLabel.style.transform = `translate(${(projected.x * 0.5 + 0.5) * width}px,${(-projected.y * 0.5 + 0.5) * height}px) translate(-50%,0)`;
      statueLabel.style.display =
        focus === "통합" &&
        projected.z > -1 &&
        projected.z < 1 &&
        camera.position.distanceTo(controls.target) < 145
          ? ""
          : "none";
      if (status.current)
        status.current.textContent = stopped
          ? "마을 일시정지"
          : `산책 ${counts.walk} · 대화 ${counts.chat} · 놀이 ${counts.play + counts.dance} · 낚시 ${counts.fish}`;
      if (eventText.current) {
        const active = world.agents.find(
          (a) => a.action === "play" && (focus === "통합" || a.guild === focus),
        );
        eventText.current.textContent = active
          ? `${active.name}님이 광장에서 공놀이를 하고 있어요.`
          : "길드원들이 각자의 하루를 보내고 있어요.";
      }
      renderer.render(scenery.scene, camera);
    }
    frame = requestAnimationFrame(render);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      visibility.disconnect();
      controls.dispose();
      api.current = null;
      renderer.domElement.removeEventListener("webglcontextlost", contextLost);
      actors.forEach((a) => {
        a.releasePortrait();
        a.rodGeometry.dispose();
        a.lineGeometry.dispose();
        a.rodMaterial.dispose();
        a.lineMaterial.dispose();
        if (a.scenePortrait) {
          scenery.scene.remove(a.scenePortrait);
          a.scenePortrait.material.map?.dispose();
          a.scenePortrait.material.dispose();
        }
      });
      circle.dispose();
      shadowMaterial.dispose();
      scenery.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      host.replaceChildren();
    };
    // The roster key changes only when the visible membership changes. Score refreshes
    // must not reset residents' walks or recreate the WebGL context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rosterKey]);
  return (
    <section className="world-shell" aria-label="움직이는 3D 마을">
      <div ref={container} className="world-canvas" />
      {error ? (
        <div className="world-error" role="alert">
          <p>{error}</p>
          <button onClick={onList}>기록 목록 보기</button>
        </div>
      ) : (
        <>
          <div className="world-topline">
            <span className="world-live">
              <i /> LIVE VILLAGE
            </span>
            <span ref={status} role="status">
              마을을 준비하고 있어요…
            </span>
          </div>
          {!ready && <p className="world-loading">3D 마을을 만들고 있어요…</p>}
          <div className="world-tools" aria-label="3D 카메라 조작">
            <button
              onClick={() => api.current?.zoom(0.8)}
              aria-label="마을 확대"
            >
              ＋
            </button>
            <button
              onClick={() => api.current?.zoom(1.25)}
              aria-label="마을 축소"
            >
              −
            </button>
            <button
              onClick={() => api.current?.reset()}
              aria-label="시점 초기화"
            >
              ↺
            </button>
            <button
              onClick={() => api.current?.overview()}
              aria-label="모든 섬 한눈에 보기"
            >
              지도
            </button>
            <details className="world-camera-options">
              <summary>시점</summary>
              <div className="world-camera-menu">
                <button aria-pressed={tour} onClick={() => setTour(!tour)}>
                  자동 둘러보기
                </button>
                <button aria-pressed={names} onClick={() => setNames(!names)}>
                  이름
                </button>
                <button
                  onClick={() => {
                    const el = container.current?.closest(".island-experience");
                    if (!el) return;
                    if (document.fullscreenElement)
                      void document.exitFullscreen();
                    else
                      void el
                        .requestFullscreen()
                        .catch(() =>
                          setNotice(
                            "전체화면을 열 수 없습니다. 일반 화면에서 계속 이용할 수 있어요.",
                          ),
                        );
                  }}
                >
                  전체화면
                </button>
              </div>
            </details>
          </div>
          <div className="world-bottomline">
            {notice && <span role="status">{notice}</span>}
            <span ref={eventText} />
            <small>
              드래그로 회전 · 스크롤 / 두 손가락으로 확대 · 캐릭터 클릭
            </small>
          </div>
        </>
      )}
    </section>
  );
}
