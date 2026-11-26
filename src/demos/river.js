import * as THREE from 'three';
import { createStage } from '../lib/stage.js';
import { noise } from '../lib/noise.js';

const LENGTH = 320;
const CHAPTERS = 7;
const meanderGLSL = /* glsl */ `
  float meander(float z) { return sin(z * 0.045) * 7.0 + sin(z * 0.017 + 1.3) * 12.0; }
`;
const meander = (z) => Math.sin(z * 0.045) * 7 + Math.sin(z * 0.017 + 1.3) * 12;

const particleVertex = /* glsl */ `
  uniform float uTime, uFlow, uCamZ, uTurb, uWidth, uLen, uPR;
  attribute vec4 aRand;
  varying float vAlpha;
  varying float vHue;
  ${noise}
  ${meanderGLSL}
  void main() {
    float speed = 3.0 + aRand.z * 4.0;
    float base = -(aRand.y * uLen + uFlow * speed);
    float z = uCamZ + 12.0 - mod(uCamZ + 12.0 - base, uLen);

    float lat = aRand.x;
    float turb = 1.0 + uTurb * 2.5;
    float w = uWidth * (1.0 + 0.35 * sin(z * 0.03));
    float x = meander(z) + lat * w + snoise(vec3(lat * 1.5, z * 0.08, uTime * 0.15)) * 0.5 * turb;
    float y = 0.08 + aRand.w * 0.06
      + snoise(vec3(x * 0.25, z * 0.25, uTime * 0.4)) * 0.07 * turb
      + uTurb * max(0.0, snoise(vec3(x * 0.8, z * 0.6, uTime * 1.2))) * 0.6;

    vec4 mv = modelViewMatrix * vec4(x, y, z, 1.0);
    gl_Position = projectionMatrix * mv;
    float d = -mv.z;
    gl_PointSize = min((1.2 + aRand.w * 2.2) * uPR * (28.0 / max(d, 0.5)), 28.0);

    vAlpha = smoothstep(1.0, 0.55, abs(lat))
      * (1.0 - smoothstep(30.0, uLen - 20.0, d))
      * smoothstep(0.5, 3.0, d);
    vHue = aRand.z;
  }
`;

const particleFragment = /* glsl */ `
  varying float vAlpha;
  varying float vHue;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, r);
    a *= a;
    vec3 teal = vec3(0.35, 0.72, 0.78);
    vec3 foam = vec3(0.91, 0.89, 0.84);
    vec3 gold = vec3(0.95, 0.72, 0.42);
    vec3 col = mix(teal, foam, vHue);
    col = mix(col, gold, step(0.93, vHue));
    gl_FragColor = vec4(col, a * vAlpha * 0.55);
  }
`;

const terrainVertex = /* glsl */ `
  uniform float uWidth;
  varying float vH;
  varying float vDist;
  varying float vDepth;
  ${noise}
  ${meanderGLSL}
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    float dist = abs(w.x - meander(w.z));
    float h = fbm(vec3(w.x * 0.035, w.z * 0.035, 0.0)) * 7.0 + 3.0 + dist * 0.06;
    float bank = smoothstep(uWidth * 0.9, uWidth * 3.5, dist);
    w.y = mix(-0.6, h, bank);
    vH = w.y;
    vDist = dist;
    vec4 mv = viewMatrix * w;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const terrainFragment = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uWidth;
  varying float vH;
  varying float vDist;
  varying float vDepth;
  void main() {
    float k = vH * 2.2;
    float f = fract(k);
    float edge = min(f, 1.0 - f);
    float line = 1.0 - smoothstep(0.0, fwidth(k) * 1.4, edge);
    vec3 base = vec3(0.035, 0.045, 0.055);
    vec3 lineCol = mix(vec3(0.25, 0.42, 0.45), vec3(0.85, 0.68, 0.45), smoothstep(2.0, 9.0, vH));
    vec3 col = base + lineCol * line * 0.55;
    float shore = smoothstep(uWidth * 2.5, uWidth * 0.9, vDist);
    col += vec3(0.1, 0.25, 0.28) * shore * 0.25;
    col = mix(col, uFogColor, smoothstep(15.0, 120.0, vDepth));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const lanternVertex = /* glsl */ `
  uniform float uTime, uPR;
  attribute float aPhase;
  varying float vFade;
  void main() {
    vec3 p = position;
    p.y += sin(uTime * 0.8 + aPhase) * 0.25;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float d = -mv.z;
    gl_PointSize = uPR * 260.0 / max(d, 1.0);
    vFade = 1.0 - smoothstep(40.0, 140.0, d);
  }
`;

const lanternFragment = /* glsl */ `
  varying float vFade;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float core = smoothstep(0.08, 0.0, r);
    float halo = smoothstep(0.5, 0.0, r);
    vec3 col = vec3(0.98, 0.78, 0.48);
    gl_FragColor = vec4(col, (core + halo * halo * 0.5) * vFade);
  }
`;

export function initRiver(canvas) {
  const stage = createStage(canvas, { dpr: 1.5 });
  const { renderer } = stage;
  const fogColor = new THREE.Color(0x07090c);
  renderer.setClearColor(fogColor, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);

  const uniforms = {
    uTime: { value: 0 },
    uFlow: { value: 0 },
    uCamZ: { value: 0 },
    uTurb: { value: 0 },
    uWidth: { value: 3.2 },
    uLen: { value: 160 },
    uPR: { value: renderer.getPixelRatio() },
    uFogColor: { value: fogColor },
  };

  const COUNT = 45000;
  const rand = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) {
    const lat = Math.random() * 2 - 1;
    rand[i * 4] = Math.sign(lat) * Math.pow(Math.abs(lat), 0.7);
    rand[i * 4 + 1] = Math.random();
    rand[i * 4 + 2] = Math.random();
    rand[i * 4 + 3] = Math.random();
  }
  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
  particleGeo.setAttribute('aRand', new THREE.BufferAttribute(rand, 4));
  const particles = new THREE.Points(
    particleGeo,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: particleVertex,
      fragmentShader: particleFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  particles.frustumCulled = false;
  scene.add(particles);

  const TERRAIN_W = 160;
  const TERRAIN_D = 200;
  const SEG_X = 220;
  const SEG_Z = 280;
  const terrainGeo = new THREE.PlaneGeometry(TERRAIN_W, TERRAIN_D, SEG_X, SEG_Z);
  terrainGeo.rotateX(-Math.PI / 2);
  const terrain = new THREE.Mesh(
    terrainGeo,
    new THREE.ShaderMaterial({ uniforms, vertexShader: terrainVertex, fragmentShader: terrainFragment }),
  );
  terrain.frustumCulled = false;
  scene.add(terrain);

  const lanternPos = [];
  const lanternPhase = [];
  for (let i = 0; i < CHAPTERS; i++) {
    const z = 8 - ((i + 0.55) / CHAPTERS) * LENGTH - 14;
    const side = i % 2 ? 1 : -1;
    lanternPos.push(meander(z) + side * 6.5, 1.6, z);
    lanternPhase.push(i * 1.7);
  }
  const lanternGeo = new THREE.BufferGeometry();
  lanternGeo.setAttribute('position', new THREE.Float32BufferAttribute(lanternPos, 3));
  lanternGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(lanternPhase, 1));
  const lanterns = new THREE.Points(
    lanternGeo,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: lanternVertex,
      fragmentShader: lanternFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  lanterns.frustumCulled = false;
  scene.add(lanterns);

  let progress = 0;
  let smooth = 0;
  let flow = 0;
  let last = 0;
  const ptr = new THREE.Vector2();
  const look = new THREE.Vector3();
  const stepX = TERRAIN_W / SEG_X;
  const stepZ = TERRAIN_D / SEG_Z;

  stage.onResize = (w, h) => {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  stage.onFrame = (t) => {
    const dt = Math.min(t - last, 0.05);
    last = t;
    smooth += (progress - smooth) * 0.06;

    const rapids = Math.exp(-Math.pow((smooth - 0.5) / 0.07, 2));
    const delta = THREE.MathUtils.smoothstep(smooth, 0.8, 1.0);
    flow += dt * (1 + rapids * 1.8);

    uniforms.uTime.value = t;
    uniforms.uFlow.value = flow;
    uniforms.uTurb.value = rapids;
    uniforms.uWidth.value = 3.2 + delta * 22;

    const camZ = 8 - smooth * LENGTH;
    uniforms.uCamZ.value = camZ;
    ptr.lerp(stage.pointer, 0.05);

    camera.position.set(
      meander(camZ) + ptr.x * 1.5,
      3.2 + ptr.y * 0.8 + Math.sin(t * 0.4) * 0.15 - rapids * 1.0 + delta * 4.0,
      camZ,
    );
    look.set(meander(camZ - 14), 0.4 - delta * 1.5, camZ - 14);
    camera.lookAt(look);
    camera.rotateZ(Math.sin(t * 0.9) * 0.02 * rapids);

    terrain.position.set(
      Math.round(meander(camZ - 70) / stepX) * stepX,
      0,
      Math.round((camZ - 70) / stepZ) * stepZ,
    );

    renderer.render(scene, camera);
  };

  stage.resize();
  return {
    setProgress(p) {
      progress = p;
    },
  };
}
