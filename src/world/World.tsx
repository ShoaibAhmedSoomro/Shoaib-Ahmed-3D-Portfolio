import { useEffect, useRef } from "react";
import * as THREE from "three";
import { gsap } from "gsap";
import { RoughEase } from "gsap/EasePack";
import { clockText, CONTACT, CUTS, DAY, hourAt, readScroll, shotAt, STACK, WORK, type Shot } from "./shots";
import { createSky, setHour, sky, skyLight } from "./sky";
import { createWater } from "./water";
import { createFarm, createScreens } from "./farm";
import { createHall } from "./hall";
import { createRoom } from "./room";
import { createStars } from "./stars";

gsap.registerPlugin(RoughEase);

const { clamp, smoothstep } = THREE.MathUtils;

/** The film behind the page. Scroll position in, one frame out. */
const World = () => {
  const holder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = holder.current!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const phone = window.matchMedia("(max-width: 820px)").matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.debug.checkShaderErrors = import.meta.env.DEV; // the check makes the browser wait for every shader
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.environmentIntensity = 0;
    const fog = new THREE.Fog("#000", 300, 3400);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 14000);
    const water = createWater(phone ? 512 : 1024);
    const farm = createFarm();
    const screens = createScreens(new THREE.ImageLoader());
    const stars = createStars();
    const hall = createHall();
    const room = createRoom(renderer, scene, camera);
    const hemisphere = new THREE.HemisphereLight("#fff", "#0a1a20", 0.7);
    const sun = new THREE.DirectionalLight("#fff", 1);
    const outdoors = new THREE.Group();
    outdoors.add(createSky(), water, farm.group);
    scene.add(hemisphere, sun, sun.target, outdoors, room.group, screens.group, stars.group, hall.group);

    // Nothing stands under the water, so skip the mirror's clip plane: it also cut off distant towers.
    scene.onBeforeRender = (_renderer, _scene, active) => {
      if (active !== (water as unknown as { camera: THREE.Camera }).camera) return;
      active.projectionMatrix.copy(camera.projectionMatrix);
      // The mirror camera sees left and right swapped, so an off-centre lens has to lean the other way.
      const lean = camera.projectionMatrix.elements[8];
      active.projectionMatrix.elements[8] = -lean;
      (water.material as THREE.ShaderMaterial).uniforms.uLean.value = lean;
    };
    const haze = new THREE.Color(0.012, 0.05, 0.06);
    // Same lens as the hall's first frame, widened so the part of the monitor in view at the cut matches it.
    const inside = new THREE.PerspectiveCamera(112, 1.87, 0.5, 2000);
    const film = (onDisplay: boolean, hallOnly: boolean) => {
      outdoors.visible = !hallOnly;
      hall.group.visible = hallOnly;
      room.group.visible = !hallOnly && shot.set === "room";
      scene.background = hallOnly ? haze : null;
      scene.fog = hallOnly ? null : fog;
      renderer.setRenderTarget(onDisplay ? room.display : null);
      renderer.render(scene, onDisplay ? inside : camera);
      renderer.setRenderTarget(null);
    };

    let [width, height] = [1, 1];
    const resize = () => {
      width = container.clientWidth || 1;
      height = container.clientHeight || 1;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, phone ? 1.5 : 1.75));
      renderer.setSize(width, height);
      (farm.lights.material as THREE.ShaderMaterial).uniforms.uScale.value = renderer.domElement.height;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();

    const onPointer = (e: PointerEvent) => {
      room.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      room.pointer.y = 1 - (e.clientY / window.innerHeight) * 2;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    const onLost = (e: Event) => e.preventDefault();
    renderer.domElement.addEventListener("webglcontextlost", onLost);

    const sections = [...document.querySelectorAll<HTMLElement>("[data-shot]")];
    if (sections.length !== CONTACT + 1) console.error(`shots.ts expects ${CONTACT + 1} sections, the page has ${sections.length}`);
    const clock = document.getElementById("clock");
    const shot: Shot = { set: "room", pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40, shift: 0 };
    const intoHall: Shot = { ...shot, pos: new THREE.Vector3(), look: new THREE.Vector3() };
    const sway = { x: 0, y: 0 };
    let t = readScroll(sections);
    let wind = 0;
    let lastClock = "";

    const frame = (_time: number, deltaMs: number) => {
      const delta = Math.min(deltaMs / 1000, 0.1);
      const target = readScroll(sections);
      const before = t;
      // Reduced motion: the picture changes in cuts, section by section, and nothing drifts.
      t = still ? Math.round(target) : t + (target - t) * (1 - Math.exp(-delta * 6));
      if (!still) sky.uTime.value += delta;
      const time = sky.uTime.value;

      shotAt(t, shot);
      const hour = hourAt(t);
      setHour(hour);
      const now = clockText(hour);
      if (clock && now !== lastClock) clock.textContent = lastClock = now;

      hall.update(t);
      screens.group.visible = shot.set === "farm" && t > 8.6;
      fog.color.copy(sky.uHorizon.value).lerp(sky.uMid.value, 0.35);
      hemisphere.color.copy(skyLight);
      sun.color.copy(skyLight);
      sun.position.copy(sky.uSun.value.y > 0 ? sky.uSun.value : camera.up).multiplyScalar(100);

      // Scrolling is the wind: the faster you move, the faster the rotors turn.
      wind += delta * (still ? 0 : 0.55) + Math.abs(t - before) * 1.6;
      farm.setAngle(wind);
      screens.setFocus(t - WORK);
      stars.update(shot.set === "farm" ? smoothstep(1 - Math.abs(t - STACK), 0.35, 1) : 0, time);
      room.group.visible = shot.set === "room";
      room.update(t, delta, time);

      const wide = clamp(width / height / 1.5, 0, 1);
      sway.x += (room.pointer.x - sway.x) * delta * 2;
      sway.y += (room.pointer.y - sway.y) * delta * 2;
      const reach = still ? 0 : shot.pos.distanceTo(shot.look) * 0.012;
      const portrait = width < 820;
      if (portrait && t > 9.6 && t < 16.4) shot.look.x *= 1.7; // put the project screen in the middle
      if (portrait && t > CUTS[2]) shot.pos.z *= 1.45; // step back until the whole deck fits
      camera.position.copy(shot.pos);
      camera.lookAt(shot.look);
      camera.translateX(sway.x * reach + Math.sin(time * 0.35) * reach * 0.3);
      camera.translateY(sway.y * reach * 0.5);
      camera.aspect = width / height;
      // Narrow screens open the lens so the subject still fits, and lift it above the text.
      camera.fov = 2 * THREE.MathUtils.RAD2DEG * Math.atan(Math.tan((shot.fov / 2) * THREE.MathUtils.DEG2RAD) / Math.max(wide, portrait ? 0.45 : 0.62));
      camera.setViewOffset(width, height, portrait ? 0 : (-shot.shift * width) / 2, portrait ? height * 0.17 : 0, width, height);
      if (shot.set === "room" && t > 0.3 && t < 2) {
        shotAt(CUTS[0], intoHall);
        inside.position.copy(intoHall.pos);
        inside.lookAt(intoHall.look);
        film(true, true);
      }
      film(false, shot.set === "hall");

      // The other two cuts dip through black for a moment.
      const dip = still ? 1 : Math.min(...CUTS.slice(1).map((cut) => smoothstep(Math.abs(t - cut), 0.02, 0.16)));
      renderer.domElement.style.opacity = String(dip);
      document.documentElement.toggleAttribute("data-day", t > DAY);
      const words = Math.max(0, 1 - Math.abs(t - Math.round(t)) * 2.4);
      const onRight = sections[Math.round(t)]?.classList.contains("right");
      container.style.setProperty("--left", String(onRight ? 0 : words * (t < 0.5 ? 0.45 : 1)));
      container.style.setProperty("--right", String(onRight ? words : 0));
      if (!still)
        sections.forEach((section, i) => {
          const away = clamp(t - i, -1, 1);
          section.style.setProperty("--v", (1 - smoothstep(Math.abs(away), 0.1, 0.5)).toFixed(3));
          section.style.setProperty("--from", away > 0 ? "-1" : "1");
        });
    };
    gsap.ticker.add(frame);

    // Build every shader in the background now, not in the middle of a scroll. Screen and mirror each need their own.
    const prepare = async () => {
      scene.fog = fog;
      const onScreen = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(water.getRenderTarget());
      const inMirror = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      await Promise.all([onScreen, inMirror]);
    };

    let alive = true;
    room.ready
      .then(async (animations) => {
        if (!alive || !animations) return;
        await prepare().catch(() => undefined);
        if (alive && !still) animations.startIntro();
      })
      .catch(() => undefined) // Without the character the night still plays.
      .then(() => {
        if (!alive) return;
        room.lightsOn(still);
        performance.mark("lights-on");
        screens.load();
      });

    return () => {
      alive = false;
      gsap.ticker.remove(frame);
      observer.disconnect();
      window.removeEventListener("pointermove", onPointer);
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        for (const material of [mesh.material ?? []].flat()) {
          (material as THREE.MeshBasicMaterial).map?.dispose();
          material.dispose();
        }
      });
      water.dispose();
      room.display.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  return <div className="world" ref={holder} aria-hidden="true" />;
};

export default World;
