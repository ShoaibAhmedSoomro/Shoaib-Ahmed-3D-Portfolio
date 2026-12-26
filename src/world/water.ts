import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { sky } from "./sky";

export const WATER_Y = -5;

/** Shallow tidal water: a real mirror, broken up by ripples and fading into the horizon. */
export function createWater(size: number) {
  const water = new Reflector(new THREE.PlaneGeometry(9000, 9000), {
    textureWidth: size,
    textureHeight: size,
    clipBias: 0.01,
    multisample: 0,
    shader: {
      name: "Water",
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        uTime: { value: 0 },
        uLean: { value: 0 },
        uHorizon: { value: new THREE.Color() },
        uMid: { value: new THREE.Color() },
      },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix;
        varying vec4 vUv; varying vec3 vWorld;
        void main() {
          vUv = textureMatrix * vec4(position, 1.);
          vWorld = (modelMatrix * vec4(position, 1.)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform float uTime, uLean; uniform vec3 uHorizon, uMid;
        varying vec4 vUv; varying vec3 vWorld;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
          return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
        }
        float waves(vec2 p) {
          return noise(p * .09 + uTime * vec2(.16, .1)) + .5 * noise(p * vec2(.22, .3) - uTime * vec2(.2, .3)) + .25 * noise(p * .8 + uTime * .5);
        }
        void main() {
          vec3 toEye = cameraPosition - vWorld;
          float dist = length(toEye), facing = toEye.y / dist;
          vec2 p = vWorld.xz;
          float e = .6, w = waves(p);
          vec2 slope = vec2(waves(p + vec2(e, 0.)) - w, waves(p + vec2(0., e)) - w) / e;
          slope *= smoothstep(0., 70., dist) / (1. + dist * .004);
          vec2 uv = vUv.xy / vUv.w + vec2(uLean, 0.) + slope * vec2(.05, .16) * smoothstep(0., .12, facing + .04);
          vec3 mirror = texture2D(tDiffuse, clamp(uv, .002, .998)).rgb;
          float fresnel = mix(.42, .95, pow(1. - clamp(facing, 0., 1.), 3.));
          vec3 c = mix(uMid * .22, mirror, fresnel);
          c += uHorizon * smoothstep(.06, .2, slope.x + slope.y) * .1; // light catching the crests
          c = mix(c, uHorizon, smoothstep(900., 3600., dist));
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    },
  });
  water.rotation.x = -Math.PI / 2;
  water.position.y = WATER_Y;
  const uniforms = (water.material as THREE.ShaderMaterial).uniforms;
  uniforms.uTime = sky.uTime;
  uniforms.uHorizon = sky.uHorizon;
  uniforms.uMid = sky.uMid;
  return water;
}
