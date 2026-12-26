import * as THREE from "three";
import { grain } from "./sky";

// Real materials without texture files: one height field per surface gives its colour, relief, roughness and wear.
const KINDS = {
  /** Floorboards along z. */
  boards: /* glsl */ `
    vec2 b = vRest.xz / vec2(3.4, 15.); b.y += hashS(floor(b.x)) * 7.; vec2 id = floor(b), f = fract(b);
    float seed = hashS(id.x * 17. + id.y * 3.1);
    float ring = fbmS(vec3(vRest.x * 2.6 + seed * 40., vRest.z * .16, seed * 9.)), fibre = noiseS(vec3(vRest.x * 26., vRest.z * .7, seed));
    vec2 e = fwidth(vRest.xz) / vec2(3.4, 15.);
    float gap = smoothstep(0., .012 + e.x * 1.5, min(f.x, 1. - f.x)) * smoothstep(0., .003 + e.y * 1.5, min(f.y, 1. - f.y));
    tint = mix(vec3(.105, .052, .026), vec3(.21, .115, .06), ring) * (.7 + .5 * seed) * (.82 + .3 * fibre) * mix(.15, 1., gap);
    rough = mix(.62, .3, smoothstep(.35, .7, fbmS(vec3(vRest.xz * .22, 4.)))) + (1. - gap) * .4 + fibre * .08;
    height = gap * .035 + fibre * .004 + ring * .006;`,
  /** A desk top, grain along x. */
  oak: /* glsl */ `
    float ring = fbmS(vec3(vRest.x * .22, vRest.y * 2., vRest.z * 2.4)), fibre = noiseS(vec3(vRest.x * 1.1, vRest.y * 20., vRest.z * 24.));
    tint = mix(vec3(.1, .05, .026), vec3(.23, .125, .065), smoothstep(.25, .75, ring)) * (.8 + .34 * fibre);
    rough = .34 + .25 * fibre; height = fibre * .004;`,
  /** Painted plaster, darker where walls meet. */
  plaster: /* glsl */ `
    float lump = fbmS(vRest * 1.7), fine = noiseS(vRest * 9.);
    tint = diffuseColor.rgb * (.86 + .28 * lump) * mix(.45, 1., smoothstep(0., 5., vRest.y)) * mix(.55, 1., smoothstep(30., 25., vRest.y)) * mix(.55, 1., smoothstep(34., 28., abs(vRest.x) * step(1., abs(vRest.x - sign(vRest.x) * 34.)) ));
    rough = .8 + .15 * fine; height = lump * .03 + fine * .006;`,
  /** Dark coated metal with faint brushing. */
  metal: /* glsl */ `
    float brush = noiseS(vec3(vRest.x * 40., vRest.y * .8, vRest.z * 40.)), smear = fbmS(vRest * .9);
    tint = diffuseColor.rgb * (.85 + .3 * brush); rough = mix(.28, .6, smear); height = brush * .0015;`,
} as const;

export function surface(kind: keyof typeof KINDS, material: THREE.MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNoise = { value: grain };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRest;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvRest = (modelMatrix * vec4(transformed, 1.)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        varying vec3 vRest;
        float hashS(float n) { return fract(sin(n * 91.7) * 43758.5453); }
        uniform sampler2D uNoise;
        float noiseS(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          vec2 n = textureLod(uNoise, (i.xy + vec2(37., 239.) * i.z + f.xy + .5) / 256., 0.).rg; return mix(n.x, n.y, f.z); }
        float fbmS(vec3 p) { return noiseS(p) * .53 + noiseS(p * 2.1 + 5.) * .3 + noiseS(p * 4.3 + 9.) * .17; }`)
      .replace("#include <map_fragment>", `#include <map_fragment>\nvec3 tint; float rough, height; { ${KINDS[kind]} } diffuseColor.rgb = tint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(rough, .08, 1.);")
      .replace("#include <normal_fragment_maps>", /* glsl */ `#include <normal_fragment_maps>
        { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
          float near = 1. - smoothstep(.05, .3, length(fwidth(vRest)));
          normal = normalize(abs(det) * normal - sign(det) * near * (dFdx(height) * r1 + dFdy(height) * r2)); }`);
  };
  material.customProgramCacheKey = () => "surface-" + kind;
  return material;
}
