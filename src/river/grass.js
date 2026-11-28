import * as THREE from 'three';
import { noise } from '../lib/noise.js';
import { rng } from '../lib/jsnoise.js';
import { heightGLSL, paletteGLSL } from './land.js';
import { groundColorGLSL } from './terrain.js';

// A patch of blades that tiles itself around a moving centre, so the whole land reads as
// grass while only one patch is ever drawn. Height, colour and growth come from the shared
// height field and palette.
export function createGrass(shared, { count = 180000, size = 76 } = {}) {
  // More vertical segments = smoother blade silhouette.
  const ys = [0, 0.18, 0.36, 0.54, 0.72, 0.88];
  const pos = [];
  for (const y of ys) {
    const w = 1 - y * 0.85;
    pos.push(-w / 2, y, 0, w / 2, y, 0);
  }
  pos.push(0, 1, 0);
  const index = [];
  for (let s = 0; s < ys.length - 1; s++) {
    const a = s * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const tip = ys.length * 2;
  index.push(tip - 2, tip - 1, tip);

  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(index);

  const random = rng(42);
  const offsets = new Float32Array(count * 2);
  const rand = new Float32Array(count * 4);
  const side = Math.ceil(Math.sqrt(count));
  const cell = size / side;
  for (let k = 0; k < count; k++) {
    offsets[k * 2] = ((k % side) + random()) * cell;
    offsets[k * 2 + 1] = (Math.floor(k / side) + random()) * cell;
    for (let c = 0; c < 4; c++) rand[k * 4 + c] = random();
  }
  g.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 2));
  g.setAttribute('aRand', new THREE.InstancedBufferAttribute(rand, 4));
  g.instanceCount = count;

  const uniforms = { uCenter: { value: new THREE.Vector2() }, uSize: { value: size } };
  const material = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.15,
  });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, {
      uHeight: shared.uHeight,
      uHeightBounds: shared.uHeightBounds,
      uPalette: shared.uPalette,
      uLen: shared.uLen,
      uTime: shared.uTime,
      uSunColor: shared.uSunColor,
      uSunDir: shared.uSunDir,
    });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec2 uCenter;
        uniform float uSize;
        uniform float uTime;
        attribute vec2 aOffset;
        attribute vec4 aRand;
        varying vec3 vGrass;
        varying float vTip;
        varying vec3 vWorld;
        ${noise}
        ${heightGLSL}
        ${paletteGLSL}
        ${groundColorGLSL}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec2 w = aOffset + uSize * floor((uCenter - aOffset) / uSize + 0.5);
        float h = landHeight(w);
        float hx = landHeight(w + vec2(1.0, 0.0)) - landHeight(w - vec2(1.0, 0.0));
        float hz = landHeight(w + vec2(0.0, 1.0)) - landHeight(w - vec2(0.0, 1.0));
        float slope = length(vec2(hx, hz)) * 0.5;
        float clump = snoise(vec3(w * 0.085, 0.0));
        // Only on grass, never on sand or the river bank.
        float grow = smoothstep(1.35, 2.2, h)
          * (1.0 - smoothstep(0.28, 0.55, slope))
          * smoothstep(-0.2, 0.35, clump)
          * (1.0 - smoothstep(12.0, 18.0, h));
        grow *= 1.0 - smoothstep(uSize * 0.28, uSize * 0.48, length(w - uCenter));
        float tall = 0.08 + aRand.y * 0.1;
        float H = tall * grow;
        vec3 objectNormal = normalize(vec3(hx * -0.5, 1.0, hz * -0.5));`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position;
        float yy = position.y;
        transformed.x *= 0.22 * (0.8 + aRand.w * 0.4);
        transformed.y *= H;
        transformed.z += (aRand.z - 0.35) * yy * yy * H * 0.6;
        float a = aRand.x * 6.2831;
        transformed.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * transformed.xz;
        float gust = snoise(vec3(w * 0.045 - uTime * vec2(0.32, 0.1), uTime * 0.12));
        float bend = (0.22 + 0.5 * max(gust, -0.2)) * yy * yy * H;
        transformed.xz += normalize(vec2(0.55, 0.85)) * bend;
        transformed.xz += vec2(sin(uTime * 2.6 + aRand.x * 30.0), cos(uTime * 2.2 + aRand.y * 20.0)) * 0.025 * yy * H;
        transformed.y -= bend * 0.35 * yy;
        transformed += vec3(w.x, h - 0.02, w.y);
        vGrass = groundColor(w, h, slope) * (0.82 + 0.36 * aRand.w);
        vTip = yy;
        vWorld = transformed;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vGrass;\nvarying float vTip;\nvarying vec3 vWorld;\nuniform vec3 uSunColor;\nuniform vec3 uSunDir;',
      )
      .replace(
        'vec4 diffuseColor = vec4( diffuse, opacity );',
        `vec3 gcol = vGrass * mix(0.92, 1.05, vTip);
        vec4 diffuseColor = vec4(gcol, opacity);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 toCam = normalize(cameraPosition - vWorld);
        float back = pow(max(dot(-toCam, uSunDir), 0.0), 5.0) * vTip;
        outgoingLight += vGrass * uSunColor * back * 0.08;
        #include <opaque_fragment>`,
      );
  };

  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.update = (cx, cz) => uniforms.uCenter.value.set(cx, cz);
  return mesh;
}
