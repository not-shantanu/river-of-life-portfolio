import * as THREE from 'three';
import gsap from 'gsap';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createStage } from '../lib/stage.js';
import { noise } from '../lib/noise.js';

const COUNT = 14000;

function sample(geometry) {
  const sampler = new MeshSurfaceSampler(new THREE.Mesh(geometry.toNonIndexed())).build();
  const out = new Float32Array(COUNT * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < COUNT; i++) {
    sampler.sample(p);
    p.toArray(out, i * 3);
  }
  return out;
}

function shapes() {
  const seed = new THREE.SphereGeometry(1.1, 48, 32);

  const walls = new THREE.BoxGeometry(1.6, 1.1, 1.3).translate(0, -0.4, 0);
  const roof = new THREE.ConeGeometry(1.35, 0.9, 4).rotateY(Math.PI / 4).translate(0, 0.6, 0);
  const home = mergeGeometries([walls, roof]).rotateY(0.6);

  const body = new THREE.CylinderGeometry(0.2, 0.2, 2.2, 6).translate(0, -0.2, 0);
  const tip = new THREE.ConeGeometry(0.2, 0.6, 6).rotateX(Math.PI).translate(0, -1.6, 0);
  const pencil = mergeGeometries([body, tip]).rotateZ(-0.7);

  const screen = new THREE.BoxGeometry(2.9, 1.8, 0.06).rotateY(-0.35);

  const ocean = new THREE.PlaneGeometry(4.4, 4.4, 80, 80);
  const pos = ocean.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, 0.16 * Math.sin(x * 2.2) + 0.1 * Math.cos(y * 3.1 + x));
  }
  ocean.rotateX(-1.15).translate(0, -0.3, 0);

  return [seed, home, pencil, screen, ocean].map(sample);
}

const vertexShader = /* glsl */ `
  uniform float uTime, uProgress, uPR;
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute float aRand;
  varying float vRand;
  ${noise}
  void main() {
    float p = clamp((uProgress - aRand * 0.35) / 0.65, 0.0, 1.0);
    p = p * p * (3.0 - 2.0 * p);
    vec3 pos = mix(aFrom, aTo, p);
    float swirl = sin(p * 3.14159);
    vec3 n = vec3(
      snoise(pos * 0.8 + uTime * 0.2),
      snoise(pos * 0.8 + 17.0 + uTime * 0.2),
      snoise(pos * 0.8 + 31.0 + uTime * 0.2));
    pos += n * (0.03 + swirl * 0.9);
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (1.0 + aRand * 1.8) * uPR * (9.0 / -mv.z);
    vRand = aRand;
  }
`;

const fragmentShader = /* glsl */ `
  varying float vRand;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.1, r);
    vec3 col = mix(vec3(0.55, 0.78, 0.8), vec3(0.95, 0.92, 0.86), vRand);
    col = mix(col, vec3(0.97, 0.74, 0.44), step(0.9, vRand));
    gl_FragColor = vec4(col, a * 0.85);
  }
`;

export function initMorph(canvas, { onChange } = {}) {
  const stage = createStage(canvas);
  const { renderer } = stage;
  renderer.setClearColor(0x090c10, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 0.2, 6.5);

  const targets = shapes();
  const rand = new Float32Array(COUNT).map(() => Math.random());
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(targets[0].slice(), 3));
  geo.setAttribute('aFrom', new THREE.BufferAttribute(targets[0].slice(), 3));
  geo.setAttribute('aTo', new THREE.BufferAttribute(targets[0].slice(), 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));

  const uniforms = { uTime: { value: 0 }, uProgress: { value: 1 }, uPR: { value: renderer.getPixelRatio() } };
  const points = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  points.frustumCulled = false;
  scene.add(points);

  let index = 0;
  let busy = false;
  let idle = 0;

  function next() {
    if (busy) return;
    busy = true;
    idle = 0;
    const from = geo.attributes.aFrom;
    const to = geo.attributes.aTo;
    from.array.set(to.array);
    index = (index + 1) % targets.length;
    to.array.set(targets[index]);
    from.needsUpdate = true;
    to.needsUpdate = true;
    onChange?.(index);
    gsap.fromTo(
      uniforms.uProgress,
      { value: 0 },
      { value: 1, duration: 2.2, ease: 'power2.inOut', onComplete: () => (busy = false) },
    );
  }
  canvas.addEventListener('click', next);

  const ptr = new THREE.Vector2();
  let last = 0;
  stage.onResize = (w, h) => {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  stage.onFrame = (t) => {
    const dt = Math.min(t - last, 0.05);
    last = t;
    idle += dt;
    if (idle > 4.5) next();
    ptr.lerp(stage.pointer, 0.05);
    uniforms.uTime.value = t;
    points.rotation.y = t * 0.12 + ptr.x * 0.6;
    points.rotation.x = -ptr.y * 0.3;
    renderer.render(scene, camera);
  };
  stage.resize();
  onChange?.(0);
}
