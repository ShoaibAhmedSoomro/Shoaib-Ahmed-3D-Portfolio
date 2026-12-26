import * as THREE from "three";
import { renderToStaticMarkup } from "react-dom/server";
import { SKY_CENTRE } from "./shots";
import { stack } from "../data/stack";

/** The tools I use, drawn as a constellation above the farm. */
export function createStars() {
  const group = new THREE.Group();
  group.position.copy(SKY_CENTRE);
  const points = stack.map((_, i) => {
    // Sunflower spiral, so the glyphs never overlap whatever the count.
    const angle = i * 2.39996;
    const radius = 78 * Math.sqrt(i + 0.6);
    return new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.82, Math.sin(i * 5.1) * 60);
  });
  const sprites = stack.map(([, Icon], i) => {
    const material = new THREE.SpriteMaterial({ transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const c = canvas.getContext("2d")!;
      c.shadowColor = "#9fe9f2";
      c.shadowBlur = 34;
      c.drawImage(image, 56, 56, 144, 144);
      material.map = new THREE.CanvasTexture(canvas);
      material.map.colorSpace = THREE.SRGBColorSpace;
      material.needsUpdate = true;
    };
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(renderToStaticMarkup(<Icon size={288} color="#f2f7f5" />));
    const sprite = new THREE.Sprite(material);
    sprite.position.copy(points[i]);
    sprite.scale.setScalar(104);
    group.add(sprite);
    return sprite;
  });
  // Join each star to its nearest earlier neighbour: one connected figure, no crossings to speak of.
  const line: THREE.Vector3[] = [];
  points.forEach((p, i) => {
    if (!i) return;
    const q = points.slice(0, i).reduce((a, b) => (p.distanceTo(b) < p.distanceTo(a) ? b : a));
    const gap = p.clone().sub(q).setLength(44);
    line.push(p.clone().sub(gap), q.clone().add(gap));
  });
  const lines = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(line),
    new THREE.LineBasicMaterial({ color: "#8fd6df", transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false })
  );
  group.add(lines);
  const update = (near: number, time: number) => {
    group.visible = near > 0.01;
    group.rotation.z = Math.sin(time * 0.1) * 0.05;
    group.rotation.y = Math.sin(time * 0.17) * 0.16;
    (lines.material as THREE.LineBasicMaterial).opacity = near * near * 0.5;
    sprites.forEach((sprite, i) => {
      sprite.material.opacity = sprite.material.map ? THREE.MathUtils.clamp(near * 2.2 - i * 0.07, 0, 1) : 0;
    });
  };
  return { group, update };
}
