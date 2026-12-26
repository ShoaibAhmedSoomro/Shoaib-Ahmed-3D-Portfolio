import * as THREE from "three";

// The picture is drawn into a float buffer first, then developed: bloom, sun shafts, grain, sRGB.
// Colours in that buffer are already tone mapped. Its alpha says how strongly each pixel glows, so white
// logo cards and Shoaib's face (toneMapped: false) keep their exact colours and never bloom.
const DEVELOP = /* glsl */ `
#ifdef EXACT
  #ifdef OPAQUE
    gl_FragColor.a = 0.;
  #endif
#else
  #ifdef OPAQUE
    gl_FragColor.a = 1. - exp(-max(0., max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)) - 1.9) * .3);
  #endif
  gl_FragColor.rgb = aces(gl_FragColor.rgb);
#endif`;

/** three's own ACES curve, for shaders that write scene light. three skips it for render targets. */
const ACES = /* glsl */ `
vec3 aces(vec3 c) {
  c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c / .6;
  c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081);
  return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.);
}`;
THREE.ShaderChunk.common += ACES;
THREE.ShaderChunk.tonemapping_fragment = DEVELOP;

/** Marks everything that must keep its exact colours. Call before the shaders are built. */
export const keepExact = (root: THREE.Object3D) =>
  root.traverse((object) => {
    for (const material of [(object as THREE.Mesh).material ?? []].flat()) {
      if (material.toneMapped || material.defines?.EXACT === "") continue;
      material.defines = { ...material.defines, EXACT: "" };
      material.needsUpdate = true;
    }
  });

const VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";

export function createFilm(renderer: THREE.WebGLRenderer, phone: boolean) {
  const float = { type: THREE.HalfFloatType, depthBuffer: false };
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const LEVELS = phone ? 4 : 6;
  const chain = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(1, 1, float));
  const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, blending: THREE.Blending = THREE.NoBlending) =>
    new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, blending, depthTest: false, depthWrite: false });
  const first = pass(
    /* glsl */ `
    uniform sampler2D uFrom; uniform vec2 uPixel; varying vec2 vUv;
    vec3 glow(vec2 o) { vec4 c = texture2D(uFrom, vUv + o * uPixel); vec3 g = c.rgb * c.a; return clamp(g, 0., 1.); }
    void main() { gl_FragColor = vec4((glow(vec2(-1.)) + glow(vec2(1., -1.)) + glow(vec2(-1., 1.)) + glow(vec2(1.))) * .25, 1.); }`,
    { uFrom: { value: target.texture }, uPixel: { value: new THREE.Vector2() } }
  );
  const down = pass(
    /* glsl */ `
    uniform sampler2D uFrom; uniform vec2 uPixel; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(uFrom, vUv) * 4.;
      for (int i = 0; i < 4; i++) c += texture2D(uFrom, vUv + (vec2(i & 1, i >> 1) * 2. - 1.) * uPixel);
      gl_FragColor = c / 8.;
    }`,
    { uFrom: { value: null }, uPixel: { value: new THREE.Vector2() } }
  );
  const up = pass(
    /* glsl */ `
    uniform sampler2D uFrom; uniform vec2 uPixel; varying vec2 vUv;
    void main() {
      vec4 c = vec4(0.);
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(uFrom, vUv + vec2(x, y) * uPixel) * float((2 - abs(x)) * (2 - abs(y)));
      gl_FragColor = vec4(c.rgb / 16., 1.); // alpha would multiply from level to level
    }`,
    { uFrom: { value: null }, uPixel: { value: new THREE.Vector2() } },
    THREE.AdditiveBlending
  );
  const develop = pass(
    /* glsl */ `
    uniform sampler2D uFrame, uBloom; uniform float uBloomAmount, uShafts, uTime, uAspect; uniform vec2 uSunAt; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 frame = texture2D(uFrame, vUv);
      vec3 light = texture2D(uBloom, vUv).rgb * uBloomAmount;
      if (uShafts > .001) {
        // Sun shafts: light smeared away from the sun, blocked by whatever stands in front of it.
        vec2 step = (uSunAt - vUv) / 18.; vec2 at = vUv + step * hash(gl_FragCoord.xy); vec3 sum = vec3(0.);
        for (int i = 0; i < 18; i++) { sum += texture2D(uBloom, at).rgb * .3 * (1. - float(i) / 20.); at += step; }
        light += sum / 18. * uShafts;
      }
      // Screen blend: glow adds light without burning out what is already bright.
      vec3 c = 1. - (1. - clamp(frame.rgb, 0., 1.)) * exp(-light);
      vec2 d = (vUv - .5) * vec2(min(uAspect, 1.4), 1.);
      c *= 1. - .22 * smoothstep(.25, .95, length(d)) * step(.0001, uBloomAmount);
      c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
      c += (hash(gl_FragCoord.xy + fract(uTime) * 91.) - .5) / 255. * 3.;
      gl_FragColor = vec4(c, 1.);
    }`,
    {
      uFrame: { value: target.texture }, uBloom: { value: chain[0].texture }, uBloomAmount: { value: 1.6 }, uShafts: { value: 0 },
      uSunAt: { value: new THREE.Vector2() }, uTime: { value: 0 }, uAspect: { value: 1 },
    }
  );
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const lens = new THREE.Camera();
  const draw = (material: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget | null, to: THREE.WebGLRenderTarget | null) => {
    if (from) {
      material.uniforms.uFrom.value = from.texture;
      material.uniforms.uPixel.value.set(1 / from.width, 1 / from.height);
    }

    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(quad, lens);
  };

  return {
    target,
    settings: develop.uniforms,
    setSize(width: number, height: number) {
      target.setSize(width, height);
      chain.forEach((level, i) => level.setSize(Math.max(2, width >> (i + 1)), Math.max(2, height >> (i + 1))));
      develop.uniforms.uAspect.value = width / height;
    },
    /** Turns the drawn frame into the picture on the page. */
    develop() {
      const { autoClear } = renderer;
      renderer.autoClear = false;
      draw(first, target, chain[0]);
      for (let i = 1; i < LEVELS; i++) draw(down, chain[i - 1], chain[i]);
      for (let i = LEVELS - 1; i > 0; i--) draw(up, chain[i], chain[i - 1]);
      draw(develop, null, null);
      renderer.autoClear = autoClear;
    },
    dispose() {
      [target, ...chain].forEach((buffer) => buffer.dispose());
      [first, down, up, develop].forEach((material) => material.dispose());
      quad.geometry.dispose();
    },
  };
}
