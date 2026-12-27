import * as THREE from "three";
import type { IconType } from "react-icons";
import { renderToStaticMarkup } from "react-dom/server";
import { tech, type Tech } from "../data/stack";
import { fetchImage } from "../utils/fetchFile";

export const FONT = "Archivo, system-ui, sans-serif";
const fonts = Promise.all([document.fonts.load(`600 40px Archivo`), document.fonts.load(`500 40px Archivo`)]).catch(() => undefined);

/** A texture painted with 2D canvas, once the site font is in. */
export function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void | Promise<void>) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  fonts.then(() => draw(canvas.getContext("2d")!)).then(() => (map.needsUpdate = true));
  return map;
}

export async function icon(c: CanvasRenderingContext2D, Icon: IconType, color: string, x: number, y: number, size: number) {
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(renderToStaticMarkup(<Icon size={size} color={color} />));
  await image.decode();
  c.drawImage(image, x, y, size, size);
}

/** Draws an image file as large as fits a square around the middle of the canvas. */
export async function logo(c: CanvasRenderingContext2D, src: string, size: number) {
  const image = await fetchImage(src);
  const k = size / Math.max(image.naturalWidth, image.naturalHeight);
  const [w, h] = [image.naturalWidth * k, image.naturalHeight * k];
  c.drawImage(image, (c.canvas.width - w) / 2, (c.canvas.height - h) / 2, w, h);
}

const rounded = (w: number, h: number, r: number) => {
  const s = new THREE.Shape();
  const [x, y] = [-w / 2, -h / 2];
  s.moveTo(x + r, y).lineTo(x + w - r, y).quadraticCurveTo(x + w, y, x + w, y + r).lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h).lineTo(x + r, y + h).quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r).quadraticCurveTo(x, y, x + r, y);
  return s;
};

/** A slab with rounded corners and a picture on its front. */
export function slab(w: number, h: number, depth: number, radius: number, map: THREE.Texture, edge: string) {
  const group = new THREE.Group();
  const shape = rounded(w, h, radius);
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 }),
    new THREE.MeshBasicMaterial({ color: edge, fog: false, toneMapped: false })
  );
  body.position.z = -depth;
  const front = new THREE.ShapeGeometry(shape, 8);
  const p = front.attributes.position;
  front.setAttribute("uv", new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [p.getX(i) / w + 0.5, p.getY(i) / h + 0.5]).flat(), 2));
  const face = new THREE.Mesh(front, new THREE.MeshBasicMaterial({ map, fog: false, toneMapped: false }));
  face.position.z = depth * 0.02;
  group.add(body, face);
  return group;
}

/** An app-icon style tile, 4 units wide, with a tool's real logo and its name. */
export function tile(name: Tech) {
  const [Icon, color] = tech[name];
  const map = paint(384, 384, async (c) => {
    c.fillStyle = "#f3f7f6";
    c.fillRect(0, 0, 384, 384);
    c.fillStyle = "#06232c";
    c.textAlign = "center";
    c.font = `600 ${name.length > 11 ? 40 : 46}px ${FONT}`;
    c.fillText(name, 192, 334);
    await icon(c, Icon, color, 97, 62, 190);
  });
  return slab(4, 4, 0.5, 0.62, map, "#8fb4b8");
}
