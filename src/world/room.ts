import * as THREE from "three";
import { gsap } from "gsap";
import setCharacter from "../components/Character/utils/character";
import setAnimations from "../components/Character/utils/animationUtils";
import { LOGO, LOGO_BOX } from "../components/ui/logoPaths";
import { paint } from "./draw";
import { keepExact } from "./film";
import { AIR, sky, skyLight } from "./sky";
import { GROUND, surface } from "./surfaces";
import { rimLight } from "../components/Character/utils/dressCharacter";

const { lerp, smoothstep } = THREE.MathUtils;

/** The office: Shoaib at his desk, high above the city. */
export function createRoom(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const group = new THREE.Group();
  const matte = (color: string, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });
  const [W, BACK, FRONT, TOP] = [34, -20, 42, 30]; // half width, window, wall behind the camera, ceiling
  const wall = surface("plaster", matte("#26343a"));
  const metal = surface("metal", matte("#12191c", 0.5));
  // Walls are one-sided, so the camera can stand behind them and still see in.
  const side = (w: number, h: number, material: THREE.Material, x: number, y: number, z: number, rx: number, ry: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  const [long, middle] = [FRONT - BACK, (FRONT + BACK) / 2];
  side(W * 2, long, surface("boards", matte("#fff")), 0, GROUND, middle, -Math.PI / 2, 0);
  side(W * 2, long, matte("#10181c"), 0, TOP, middle, Math.PI / 2, 0);
  side(long, TOP, wall, -W, TOP / 2, middle, 0, Math.PI / 2);
  side(long, TOP, wall, W, TOP / 2, middle, 0, -Math.PI / 2);
  side(W * 2, TOP, wall, 0, TOP / 2, FRONT, 0, Math.PI);
  // The window: a sill, a head and slim posts, nothing at eye level.
  box(W * 2, 1.4, 1, 0, GROUND + 0.7, BACK, metal);
  box(W * 2, 1.4, 1, 0, TOP - 0.7, BACK, metal);
  for (let i = 0; i <= 5; i++) box(0.5, TOP, 0.7, (i / 5 - 0.5) * (W * 2 - 0.5), TOP / 2, BACK, metal);

  // Shelves on the left wall, with the logo lit on the wall between them and the window.
  const oak = surface("oak", matte("#fff"));
  const SPINES = ["#e8efec", "#ff7a4d", "#2f6f7e", "#c9a25d", "#1f3d48", "#8fb4b8"].map((color) => matte(color, 0.7));
  for (const y of [7, 13]) {
    box(4, 0.5, 26, -W + 2, y, 8, oak);
    let z = -4;
    for (let i = 0; z < 19; i++) {
      const thick = 0.7 + ((i * 37 + y * 3) % 5) * 0.16;
      const tall = 3 + ((i * 23 + y) % 6) * 0.28;
      if ((i + y) % 9 < 7) box(2.6, tall, thick - 0.06, -W + 1.9, y + 0.25 + tall / 2, z + thick / 2, SPINES[(i * 5 + y) % SPINES.length]);
      z += (i + y) % 9 < 7 ? thick : 1.6;
    }
  }
  // See-through things with a halo of their own: kept out of the bloom channel (alpha), or they burn out.
  const ownHalo = { transparent: true, blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
  const sign = new THREE.MeshBasicMaterial({
    ...ownHalo, toneMapped: false,
    map: paint(512, 580, (c) => {
      const [x, y] = LOGO_BOX;
      c.translate(51 - x, 54 - y);
      c.shadowColor = "#3fc6d8";
      // First pass for the halo on the wall, second for clean edges.
      for (const blur of [46, 0]) {
        c.shadowBlur = blur;
        for (const { d, x: [from, to], night } of LOGO) {
          c.fillStyle = c.createLinearGradient(from, 0, to, 0);
          night.forEach((color, k) => (c.fillStyle as CanvasGradient).addColorStop(k, color));
          c.fill(new Path2D(d));
        }
      }
    }),
  });
  side(7.4, 8.4, sign, -W + 0.15, 13.5, -12.2, 0, Math.PI / 2);
  // A long ceiling light over the desk.
  const tube = new THREE.MeshBasicMaterial({ color: "#000" });
  box(24, 0.3, 0.7, 0, TOP - 0.4, 2, tube);

  const lamp = new THREE.PointLight("#ffb27a", 0, 90, 1.6);
  lamp.position.set(-9, 19, -6);
  // The same lamp again as a cone, because one cone casts a shadow for a sixth of the price of a bare bulb.
  const cone = new THREE.SpotLight("#ffb27a", 0, 90, 1.15, 1, 1.6);
  cone.position.copy(lamp.position);
  cone.target.position.set(1, 4, 2);
  const key = new THREE.DirectionalLight("#ffe3c8", 0);
  key.position.set(6, 18, 20);
  const monitorLight = new THREE.PointLight("#8fe3f0", 0, 26, 1.6);
  monitorLight.position.set(0, 12, 4.4);
  for (const light of [cone, key]) {
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.radius = 5;
    light.shadow.normalBias = 0.06;
  }
  Object.assign(key.shadow.camera, { left: -40, right: 40, top: 26, bottom: -26, near: 1, far: 120 });
  const FRONT_KEY = { at: key.position.clone(), color: key.color.clone() };
  // Lights stay in the scene at all times: changing how many are on makes three.js rebuild every material.
  scene.add(lamp, cone, cone.target, key, key.target, monitorLight);

  // Dust in the air round the lamp: the light scattered along each line of sight, added up in closed form.
  const REACH = 17;
  const dust = new THREE.Mesh(
    new THREE.SphereGeometry(REACH, 32, 20),
    new THREE.ShaderMaterial({
      ...ownHalo, blending: THREE.CustomBlending, blendDst: THREE.OneFactor, blendSrc: THREE.OneFactor, depthWrite: false,
      uniforms: { ...sky, uPower: { value: 0 } }, defines: { STEPS: 1, EXACT: "" },
      vertexShader: "varying vec3 vAt; varying vec3 vEye; void main() { vAt = position; vEye = cameraPosition - modelMatrix[3].xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: /* glsl */ `
        #include <common>
        ${AIR}
        varying vec3 vAt, vEye; uniform float uPower;
        void main() {
          vec3 d = normalize(vAt - vEye), closest = vEye - d * dot(vEye, d);
          float h = max(length(closest), .6), edge = 1. - min(1., h * h / ${(REACH * REACH).toFixed(1)});
          float drift = .55 + .9 * noise(closest * .22 + vec3(uTime * .05, -uTime * .03, 0.));
          gl_FragColor = vec4(vec3(1., .62, .34) * atan(sqrt(edge) * ${REACH.toFixed(1)} / h) / h * edge * edge * drift * uPower, 0.);
        }`,
    })
  );
  dust.position.copy(lamp.position);
  group.add(dust);

  // Soft boxes for the clothes and desk to reflect: warm from the lamp side, window-coloured from the other.
  const studio = new THREE.Scene();
  studio.background = new THREE.Color("#1a2a30");
  const softBox = (color: string, strength: number, x: number, y: number, z: number, size: number) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide, toneMapped: false }));
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  };
  softBox("#ffd2a6", 7, -8, 5, 3, 7);
  softBox("#8fd6df", 4, 9, 3, 1, 7);
  softBox("#ffffff", 3, 0, 9, 4, 8);
  softBox("#8fd6df", 5, 2, 4, -9, 8);
  keepExact(studio);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio, 0.04).texture;
  pmrem.dispose();

  const power = { value: 0 };
  let mixer: THREE.AnimationMixer | undefined;
  let head: THREE.Object3D | undefined;
  let neck: THREE.Object3D | undefined;
  let hands: THREE.Object3D[] = [];
  let screenGlow: THREE.MeshStandardMaterial | undefined;
  let monitor: THREE.Object3D | undefined;
  // What he is working on: the code editor, live, which the camera then flies into.
  const display = new THREE.WebGLRenderTarget(1024, 548, { type: THREE.HalfFloatType });

  const ready = setCharacter(renderer, scene, camera)
    .loadCharacter()
    .then((gltf) => {
      if (!gltf) return;
      const animations = setAnimations(gltf);
      mixer = animations.mixer;
      const character = gltf.scene;
      head = character.getObjectByName("spine006");
      neck = character.getObjectByName("spine005");
      hands = ["handL", "handR"].map((name) => character.getObjectByName(name)!);
      const ground = character.getObjectByName("ground");
      if (ground) ground.visible = false;
      // The rig's white desk and chair glare at night.
      const recolor = (names: string[], color: string, roughness: number, finish?: Parameters<typeof surface>[0]) => {
        for (const name of names)
          character.getObjectByName(name)?.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) (child as THREE.Mesh).material = finish ? surface(finish, matte(color, roughness)) : matte(color, roughness);
          });
      };
      const hand = (character.getObjectByName("Hand") as THREE.Mesh | undefined)?.material as THREE.MeshStandardMaterial | undefined;
      hand?.color.multiplyScalar(0.62); // these lights are brighter than the ones its colour was matched under
      recolor(["Plane002"], "#fff", 0.45, "oak");
      recolor(["Plane", "Plane003", "Cube002"], "#141c20", 0.5, "metal");
      recolor(["Plane004"], "#1d262b", 0.35);
      monitor = character.getObjectByName("Plane004");
      const face = new THREE.Mesh(new THREE.PlaneGeometry(5.3, 2.83), new THREE.MeshBasicMaterial({ map: display.texture, toneMapped: false }));
      face.position.set(0, 2.675, -0.235);
      face.rotation.y = Math.PI;
      monitor?.add(face);
      screenGlow = (character.getObjectByName("screenlight") as THREE.Mesh | undefined)?.material as THREE.MeshStandardMaterial | undefined;
      screenGlow?.emissive.set("#8fe3f0");
      if (screenGlow) Object.assign(screenGlow, ownHalo);
      character.traverse((child) => {
        const mesh = child as THREE.Mesh;
        // His face keeps the light it was photographed in, so it throws shadows but takes none.
        mesh.castShadow = mesh.isMesh && !(mesh as unknown as THREE.InstancedMesh).isInstancedMesh && mesh.name !== "screenlight";
        mesh.receiveShadow = mesh.isMesh && !["head", "earL", "earR", "neck"].includes(mesh.name);
      });
      group.add(character);
      return animations;
    });

  /** The desk lights come on: the first thing that happens on the page. */
  const lightsOn = (still: boolean) =>
    gsap.to(power, { value: 1, duration: still ? 0 : 1.8, ease: still ? "none" : "rough({strength: 1.6, points: 14, template: power2.in, randomize: true})" });

  const pointer = { x: 0, y: 0 };
  const update = (t: number, delta: number, time: number) => {
    const p = group.visible ? Math.max(0, power.value) : 0; // the flicker can dip below zero
    // Seen from the front the monitor would hide him, so it rises out of the desk once the camera has moved round.
    const front = t > 9 ? 0 : smoothstep(t, 0.3, 0.75);
    if (monitor) {
      monitor.visible = front > 0.01;
      monitor.scale.y = Math.max(front, 0.01);
    }
    if (screenGlow) {
      screenGlow.opacity = front;
      screenGlow.emissiveIntensity = 2.2 + Math.sin(time * 7) * 0.2 + Math.sin(time * 2.3) * 0.5;
    }
    tube.color.set("#ffe2c4").multiplyScalar(p * 6);
    // Light from the window behind him: it edges the suit and shines through ears and fingers.
    rimLight.copy(skyLight).multiplyScalar(p * (0.5 + 1.1 * (1 - sky.uNight.value)));
    sign.opacity = p;
    scene.environmentIntensity = 0.62 * Math.max(0, power.value);
    // Until dawn the key is a soft fill from the front; then it is the sun, laying the window posts across the floor.
    const dawn = t > 9;
    lamp.intensity = (dawn ? 60 : 190) * p;
    cone.intensity = (dawn ? 70 : 300) * p;
    key.shadow.radius = dawn ? 2 : 5;
    key.position.copy(dawn ? sky.uKey.value : FRONT_KEY.at).multiplyScalar(dawn ? 55 : 1);
    key.color.copy(dawn ? sky.uKeyLight.value : FRONT_KEY.color);
    key.intensity = (dawn ? 4 : 0.7) * p;
    dust.material.uniforms.uPower.value = p * (dawn ? 0.03 : 0.11);
    monitorLight.intensity = 24 * p * front;
    if (head && neck) {
      const looking = 1 - smoothstep(t, 0.1, 0.6);
      const k = 1 - Math.exp(-delta * 7);
      head.rotation.y = lerp(head.rotation.y, pointer.x * 0.5 * looking, k);
      head.rotation.x = lerp(head.rotation.x, lerp(-0.4, THREE.MathUtils.clamp(-pointer.y, -0.4, 0.3) - 0.26, looking), k);
      neck.rotation.x = lerp(0.6, neck.userData.rest ?? (neck.userData.rest = neck.rotation.x), looking);
    }
    mixer?.update(delta);
    for (const hand of hands) hand.scale.setScalar(0.88); // the rig animates its cartoon-sized hands back to full size
  };
  return { group, ready, lightsOn, update, pointer, display };
}
