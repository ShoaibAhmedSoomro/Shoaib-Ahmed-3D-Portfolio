import * as THREE from "three";
import { gsap } from "gsap";
import setCharacter from "../components/Character/utils/character";
import setAnimations from "../components/Character/utils/animationUtils";
import { LOGO } from "../components/ui/logoPaths";
import { paint } from "./draw";

const { lerp, smoothstep } = THREE.MathUtils;

/** The office: Shoaib at his desk, high above the city. */
export function createRoom(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const group = new THREE.Group();
  const matte = (color: string, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });
  const [W, BACK, FRONT, TOP] = [34, -20, 42, 30]; // half width, window, wall behind the camera, ceiling
  const wall = matte("#1d2a30");
  const metal = matte("#0d1417", 0.5);
  // Walls are one-sided, so the camera can stand behind them and still see in.
  const side = (w: number, h: number, material: THREE.Material, x: number, y: number, z: number, rx: number, ry: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0);
    group.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
  };
  const [long, middle] = [FRONT - BACK, (FRONT + BACK) / 2];
  const planks = paint(1024, 1024, (c) => {
    for (let x = 0; x < 8; x++)
      for (let y = 0; y < 3; y++) {
        c.fillStyle = `hsl(24 ${26 + ((x * 5 + y * 3) % 7)}% ${17 + ((x * 7 + y * 5) % 6)}%)`;
        c.fillRect(x * 128, ((x % 2) * 170 + y * 341) % 1024, 126, 339);
        c.fillRect(x * 128, ((x % 2) * 170 + y * 341) % 1024 - 1024, 126, 339);
      }
  });
  planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
  planks.repeat.set(3, 3);
  side(W * 2, long, new THREE.MeshStandardMaterial({ map: planks, roughness: 0.55 }), 0, 0, middle, -Math.PI / 2, 0);
  side(W * 2, long, matte("#10181c"), 0, TOP, middle, Math.PI / 2, 0);
  side(long, TOP, wall, -W, TOP / 2, middle, 0, Math.PI / 2);
  side(long, TOP, wall, W, TOP / 2, middle, 0, -Math.PI / 2);
  side(W * 2, TOP, wall, 0, TOP / 2, FRONT, 0, Math.PI);
  // The window: a sill, a head and slim posts, nothing at eye level.
  box(W * 2, 1.4, 1, 0, 0.7, BACK, metal);
  box(W * 2, 1.4, 1, 0, TOP - 0.7, BACK, metal);
  for (let i = 0; i <= 5; i++) box(0.5, TOP, 0.7, (i / 5 - 0.5) * (W * 2 - 0.5), TOP / 2, BACK, metal);

  // Shelves on the left wall, with the logo lit above them.
  const oak = matte("#5a3b28", 0.6);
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
  const sign = new THREE.MeshBasicMaterial({
    transparent: true, toneMapped: false,
    map: paint(512, 440, (c) => {
      c.translate(-58 + 30, -90 + 40);
      c.strokeStyle = "#bff3f8";
      c.lineCap = c.lineJoin = "round";
      c.shadowColor = "#3fc6d8";
      c.shadowBlur = 34;
      for (const [width, path] of LOGO) {
        c.lineWidth = width;
        c.stroke(new Path2D(path));
      }
    }),
  });
  side(9.3, 8, sign, -W + 0.15, 21.5, 8, 0, Math.PI / 2);
  // A long ceiling light over the desk.
  const tube = new THREE.MeshBasicMaterial({ color: "#000" });
  box(24, 0.3, 0.7, 0, TOP - 0.4, 2, tube);

  const lamp = new THREE.PointLight("#ffb27a", 0, 90, 1.6);
  lamp.position.set(-9, 19, -6);
  const key = new THREE.DirectionalLight("#ffe3c8", 0);
  key.position.set(6, 18, 20);
  const monitorLight = new THREE.PointLight("#8fe3f0", 0, 26, 1.6);
  monitorLight.position.set(0, 12, 4.4);
  // Lights stay in the scene at all times: changing how many are on makes three.js rebuild every material.
  scene.add(lamp, key, key.target, monitorLight);

  // Soft boxes for the clothes and desk to reflect: warm from the lamp side, window-coloured from the other.
  const studio = new THREE.Scene();
  studio.background = new THREE.Color("#1a2a30");
  const softBox = (color: string, strength: number, x: number, y: number, z: number, size: number) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }));
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  };
  softBox("#ffd2a6", 7, -8, 5, 3, 7);
  softBox("#8fd6df", 4, 9, 3, 1, 7);
  softBox("#ffffff", 3, 0, 9, 4, 8);
  softBox("#8fd6df", 5, 2, 4, -9, 8);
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
      const recolor = (names: string[], color: string, roughness: number) => {
        for (const name of names)
          character.getObjectByName(name)?.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) (child as THREE.Mesh).material = new THREE.MeshStandardMaterial({ color, roughness });
          });
      };
      const hand = (character.getObjectByName("Hand") as THREE.Mesh | undefined)?.material as THREE.MeshStandardMaterial | undefined;
      hand?.color.multiplyScalar(0.62); // these lights are brighter than the ones its colour was matched under
      recolor(["Plane002"], "#4a2f20", 0.45);
      recolor(["Plane", "Plane003", "Cube002"], "#141c20", 0.5);
      recolor(["Plane004"], "#1d262b", 0.35);
      monitor = character.getObjectByName("Plane004");
      const face = new THREE.Mesh(new THREE.PlaneGeometry(5.3, 2.83), new THREE.MeshBasicMaterial({ map: display.texture, toneMapped: false }));
      face.position.set(0, 2.675, -0.235);
      face.rotation.y = Math.PI;
      monitor?.add(face);
      screenGlow = (character.getObjectByName("screenlight") as THREE.Mesh | undefined)?.material as THREE.MeshStandardMaterial | undefined;
      screenGlow?.emissive.set("#8fe3f0");
      if (screenGlow) screenGlow.transparent = true;
      group.add(character);
      return animations;
    });

  /** The desk lights come on: the first thing that happens on the page. */
  const lightsOn = (still: boolean) =>
    gsap.to(power, { value: 1, duration: still ? 0 : 1.8, ease: still ? "none" : "rough({strength: 1.6, points: 14, template: power2.in, randomize: true})" });

  const pointer = { x: 0, y: 0 };
  const update = (t: number, delta: number, time: number) => {
    const p = group.visible ? power.value : 0;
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
    tube.color.set("#ffe2c4").multiplyScalar(p);
    sign.opacity = p;
    scene.environmentIntensity = 0.62 * power.value;
    lamp.intensity = 420 * p;
    key.intensity = 0.7 * p;
    monitorLight.intensity = 60 * p * front;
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
