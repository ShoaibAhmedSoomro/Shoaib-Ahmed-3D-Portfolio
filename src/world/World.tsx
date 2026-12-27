import { useEffect, useRef } from "react";
import * as THREE from "three";
import { gsap } from "gsap";
import { RoughEase } from "gsap/EasePack";
import { clockText, CONTACT, CUTS, DAY, FLOOR, hourAt, readScroll, shotAt, STACK, WORK, type Shot } from "./shots";
import { createSky, setHour, sky, skyLight } from "./sky";
import { createBranch, createCity, createOrbit, createScreens } from "./city";
import { createEditor } from "./editor";
import { createHall } from "./hall";
import { createRoom } from "./room";
import { createFilm, keepExact } from "./film";

gsap.registerPlugin(RoughEase);

const { clamp, smoothstep } = THREE.MathUtils;

/** The film behind the page. Scroll position in, one frame out. */
const World = () => {
  const holder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = holder.current!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const phone = window.matchMedia("(max-width: 820px)").matches;
    const renderer = new THREE.WebGLRenderer({ powerPreference: "high-performance" });
    renderer.debug.checkShaderErrors = import.meta.env.DEV; // the check makes the browser wait for every shader
    const film = createFilm(renderer, phone);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // only the office casts shadow maps; the city works its own out
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.environmentIntensity = 0;
    const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 14000);
    const city = createCity(phone);
    const branch = createBranch();
    const screens = createScreens(new THREE.ImageLoader());
    const orbit = createOrbit();
    const editor = createEditor();
    const hall = createHall();
    const room = createRoom(renderer, scene, camera);
    const hemisphere = new THREE.HemisphereLight("#fff", "#0a1a20", 0.7);
    const sun = new THREE.DirectionalLight("#fff", 1);
    const outdoors = new THREE.Group();
    outdoors.add(createSky(), city);
    keepExact(editor.group); // the monitor shows it before the character is in
    scene.add(hemisphere, sun, sun.target, outdoors, room.group, branch.group, screens.group, orbit.group, editor.group, hall.group);

    const haze = { room: null, city: null, editor: new THREE.Color("#071820"), hall: new THREE.Color("#0b2229") };
    /** Draws one set, on the page or on the monitor in the office. */
    const shoot = (set: Shot["set"], onDisplay: boolean) => {
      outdoors.visible = set === "room" || set === "city";
      city.position.y = sky.uLift.value = set === "room" ? -FLOOR : 0;
      room.group.visible = set === "room";
      branch.group.visible = set === "city" && t < STACK;
      screens.group.visible = set === "city" && t > 8.6;
      if (set !== "city") orbit.group.visible = false;
      editor.group.visible = set === "editor";
      hall.group.visible = set === "hall";
      scene.background = haze[set];
      renderer.shadowMap.needsUpdate = set === "room";
      renderer.setRenderTarget(onDisplay ? room.display : film.target);
      renderer.render(scene, onDisplay ? inside : camera);
      renderer.setRenderTarget(null);
    };
    const inside = new THREE.PerspectiveCamera(40, 1.87, 0.5, 2000);

    let [width, height] = [1, 1];
    // Slower graphics get a softer picture instead of a stuttering one: the resolution steps down until frames are quick.
    let quality = 1;
    let slow = 0;
    let calm = 0;
    let retries = 2; // a passing hiccup is forgiven, but a weak graphics chip is not tested for ever
    const resize = () => {
      width = container.clientWidth || 1;
      height = container.clientHeight || 1;
      renderer.setPixelRatio(Math.max(0.5, Math.min(window.devicePixelRatio, phone ? 1.5 : 1.75) * quality));
      renderer.setSize(width, height);
      film.setSize(renderer.domElement.width, renderer.domElement.height);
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
    const intoScreen: Shot = { ...shot, pos: new THREE.Vector3(), look: new THREE.Vector3() };
    const sunAt = new THREE.Vector3();
    const sway = { x: 0, y: 0 };
    let settled = false;
    let t = readScroll(sections);
    let lastClock = "";
    let lastAir = "";

    const frame = (_time: number, deltaMs: number) => {
      const delta = Math.min(deltaMs / 1000, 0.1);
      if (settled && !document.hidden) slow = deltaMs > 200 ? slow : Math.max(0, slow + (deltaMs > 21 ? 1 : -1.5));
      if (slow > 24 && quality > 0.3) {
        slow = 0;
        quality *= 0.76;
        resize();
      }
      calm = deltaMs < 18 ? calm + delta : 0;
      if (calm > 6 && quality < 1 && retries > 0) {
        calm = 0;
        retries--;
        quality = Math.min(1, quality / 0.76);
        resize();
      }
      sky.uMirror.value = quality < 0.6 ? 0 : 1; // at its lowest, the canal mirrors the sky alone
      const target = readScroll(sections);
      // Reduced motion: the picture changes in cuts, section by section, and nothing drifts.
      t = still ? Math.round(target) : t + (target - t) * (1 - Math.exp(-delta * 6));
      if (!still) sky.uTime.value += delta;
      const time = sky.uTime.value;

      shotAt(t, shot);
      const hour = hourAt(t);
      setHour(hour);
      const now = clockText(hour);
      if (clock && now !== lastClock) clock.textContent = lastClock = now;

      // The light in the scene also falls on the page's glass.
      const air = shot.set === "city" || t > DAY ? `#${skyLight.getHexString()}` : shot.set === "room" ? "#ffb27a" : "#5fd0de";
      if (air !== lastAir) document.documentElement.style.setProperty("--ambient", (lastAir = air));

      editor.update(t < CUTS[0] ? CUTS[0] : t, time, still);
      hall.update(t);
      branch.update(t, time);
      hemisphere.color.copy(skyLight);
      sun.color.copy(skyLight);
      sun.intensity = shot.set === "room" ? 0.3 * sky.uNight.value : 1; // indoors the key light is the sun, because it casts shadows
      sun.position.copy(sky.uSun.value.y > 0 ? sky.uSun.value : camera.up).multiplyScalar(100);

      screens.setFocus(t - WORK);
      orbit.update(shot.set === "city" ? smoothstep(1 - Math.abs(t - STACK), 0.35, 1) : 0, time);
      room.group.visible = shot.set === "room";
      room.update(t, delta, time);

      const wide = clamp(width / height / 1.5, 0, 1);
      sway.x += (room.pointer.x - sway.x) * delta * 2;
      sway.y += (room.pointer.y - sway.y) * delta * 2;
      const reach = still ? 0 : shot.pos.distanceTo(shot.look) * 0.012;
      const portrait = width < 820;
      if (portrait && t > 9.6 && t < 16.4) shot.look.x *= 1.7; // put the project screen in the middle
      if (portrait && t > CUTS[3]) shot.pos.z *= 1.2; // step back until the desk fits
      camera.position.copy(shot.pos);
      camera.lookAt(shot.look);
      camera.translateX(sway.x * reach + Math.sin(time * 0.35) * reach * 0.3);
      camera.translateY(sway.y * reach * 0.5);
      camera.aspect = width / height;
      // Narrow screens open the lens so the subject still fits, and lift it above the text.
      camera.fov = 2 * THREE.MathUtils.RAD2DEG * Math.atan(Math.tan((shot.fov / 2) * THREE.MathUtils.DEG2RAD) / Math.max(wide, portrait ? 0.45 : 0.62));
      camera.setViewOffset(width, height, portrait ? 0 : (-shot.shift * width) / 2, portrait ? height * 0.17 : 0, width, height);
      if (shot.set === "room" && t > 0.3 && t < 2) {
        shotAt(CUTS[0], intoScreen);
        inside.position.copy(intoScreen.pos);
        inside.lookAt(intoScreen.look);
        shoot("editor", true);
      }
      shoot(shot.set, false);
      film.settings.uTime.value = time;
      // Sun shafts, once the sun is up and in the picture.
      const { x, y, z } = sunAt.copy(sky.uSun.value).multiplyScalar(5000).add(camera.position).project(camera);
      film.settings.uSunAt.value.set(x / 2 + 0.5, y / 2 + 0.5);
      film.settings.uShafts.value = z < 1 && outdoors.visible ? smoothstep(sky.uSun.value.y, -0.04, 0.04) * (1 - smoothstep(Math.max(Math.abs(x), Math.abs(y)), 1, 1.7)) * (shot.set === "room" ? 0.16 : 0.55) : 0;
      film.develop();

      // The other cuts dip through black for a moment.
      const dip = still ? 1 : Math.min(...CUTS.slice(1).map((cut) => smoothstep(Math.abs(t - cut), 0.02, 0.16)));
      renderer.domElement.style.opacity = String(dip);
      document.documentElement.toggleAttribute("data-day", t > DAY);
      // The education section is taller than the screen, so its shade stays for all of it.
      const words = Math.max(0, 1 - Math.abs(t - Math.round(t)) * 2.4, smoothstep(t, 16.5, 16.7) * (1 - smoothstep(t, 17.35, 17.5)));
      const onRight = sections[Math.round(t)]?.classList.contains("right");
      container.style.setProperty("--left", String(onRight ? 0 : words * (t < 0.5 ? 0.85 : 1)));
      container.style.setProperty("--right", String(onRight ? words : 0));
      if (!still)
        sections.forEach((section, i) => {
          const away = clamp(t - i, -1, 1);
          section.style.setProperty("--v", (1 - smoothstep(Math.abs(away), 0.1, 0.5)).toFixed(3));
          section.style.setProperty("--from", away > 0 ? "-1" : "1");
        });
    };
    gsap.ticker.add(frame);

    // Build every shader in the background now, not in the middle of a scroll.
    const prepare = async () => {
      keepExact(scene);
      renderer.setRenderTarget(film.target);
      const built = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      await built;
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
        setTimeout(() => (settled = true), 2500);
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
      room.display.dispose();
      film.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  return <div className="world" ref={holder} aria-hidden="true" />;
};

export default World;
