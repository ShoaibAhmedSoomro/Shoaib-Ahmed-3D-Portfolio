import * as THREE from "three";
import { gsap } from "gsap";
import setCharacter from "../components/Character/utils/character";
import setAnimations from "../components/Character/utils/animationUtils";

const { lerp, smoothstep } = THREE.MathUtils;

/** The desk: a lit deck standing in the water, with Shoaib at work on it. */
export function createRoom(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const group = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(54, 1.2, 34), new THREE.MeshStandardMaterial({ color: "#10181c", roughness: 0.6, metalness: 0.4 }));
  deck.position.y = -0.65;
  group.add(deck);

  const lamp = new THREE.PointLight("#ffb27a", 0, 90, 1.6);
  lamp.position.set(-9, 19, -6);
  const key = new THREE.DirectionalLight("#ffe3c8", 0);
  key.position.set(6, 18, 20);
  const monitorLight = new THREE.PointLight("#8fe3f0", 0, 26, 1.6);
  monitorLight.position.set(0, 12, 4.4);
  // Lights stay in the scene at all times: changing how many are on makes three.js rebuild every material.
  scene.add(lamp, key, key.target, monitorLight);

  // Soft boxes for the clothes and desk to reflect: warm from the lamp side, sea-coloured from the other.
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
  let screenGlow: THREE.MeshStandardMaterial | undefined;
  let monitor: THREE.Object3D | undefined;
  // What he is working on: a live view of the server hall, which the camera then flies into.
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
  };
  return { group, ready, lightsOn, update, pointer, display };
}
