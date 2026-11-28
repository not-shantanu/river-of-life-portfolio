import * as THREE from 'three';
import { noise } from '../lib/noise.js';
import { rng, vnoise } from '../lib/jsnoise.js';
import { paperBoatGeometry } from '../core/props.js';

const C = {
  skyTop: '#7fbdb8',
  horizon: '#f0dcbc',
  skyBelow: '#9fcdc6',
  grass: '#a8ba80',
  grassLip: '#8ea56b',
  sand: '#ddd0b4',
  road: '#d6c8ac',
  earth: ['#c29672', '#a47a5a', '#86614a', '#664c3b', '#4f3b2f'],
  rock: '#9a978f',
  water: '#5ca6b0',
  waterDeep: '#3f8894',
  foam: '#eef6f2',
  walls: ['#ebe1cd', '#cdbb9f', '#aebcab', '#e6cba8', '#d9d4c7'],
  roofs: ['#b9604c', '#5f7d7b', '#d48c4c', '#7c6a5a'],
  window: '#3c4a52',
  warm: '#ffd27a',
  trees: ['#7f9d6b', '#94ae78', '#6c8b60', '#88a56f'],
  trunk: '#7a5c46',
  cloud: '#f7f3ec',
  ink: '#2e393e',
  red: '#c25959',
  wood: '#a87c58',
  pole: '#5d5c58',
};

const R = (a) => 6 + 0.35 * Math.sin(3 * a) + 0.25 * Math.sin(5 * a + 1);
const riverZ = (x) => 1.4 * Math.sin(0.45 * x) - 0.3;

let gradient;
const materials = new Map();
function toon(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  if (!materials.has(key)) {
    if (!gradient) {
      gradient = new THREE.DataTexture(new Uint8Array([95, 178, 255]), 3, 1, THREE.RedFormat);
      gradient.magFilter = gradient.minFilter = THREE.NearestFilter;
      gradient.needsUpdate = true;
    }
    materials.set(key, new THREE.MeshToonMaterial({ color, gradientMap: gradient, ...extra }));
  }
  return materials.get(key);
}

function mesh(geometry, material, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

function ribbon(points, width, y, { normals = true } = {}) {
  const pos = [];
  const uv = [];
  const nor = [];
  const idx = [];
  let along = 0;
  const side = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    tangent.subVectors(b, a).normalize();
    side.set(-tangent.z, 0, tangent.x).normalize();
    if (i > 0) along += p.distanceTo(points[i - 1]);
    const w = (typeof width === 'function' ? width(i / (points.length - 1)) : width) / 2;
    pos.push(p.x + side.x * w, (y ?? p.y), p.z + side.z * w, p.x - side.x * w, (y ?? p.y), p.z - side.z * w);
    uv.push(along, 0, along, 1);
    nor.push(0, 1, 0, 0, 1, 0);
    if (i > 0) {
      const k = i * 2;
      idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  else g.computeVertexNormals();
  return g;
}

function islandGeometry() {
  const SEG = 72;
  const rings = [
    { y: 0, s: 1.0 },
    { y: -0.26, s: 1.0 },
    { y: -1.0, s: 0.9 },
    { y: -2.0, s: 0.72 },
    { y: -3.1, s: 0.48 },
    { y: -4.3, s: 0.2 },
    { y: -5.2, s: 0.0 },
  ];
  const bandColors = [C.grassLip, ...C.earth];
  const P = rings.map((ring, k) =>
    Array.from({ length: SEG + 1 }, (_, j) => {
      const a = (j % SEG) / SEG * Math.PI * 2;
      const wobble = k > 0 ? vnoise(Math.cos(a) * 2.2 + k * 3.1, Math.sin(a) * 2.2) * 0.35 * ring.s : 0;
      const r = R(a) * ring.s + wobble;
      const y = ring.y + (k > 0 && k < rings.length - 1 ? vnoise(a * 3, k * 5.3) * 0.18 : 0);
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    }),
  );
  const pos = [];
  const col = [];
  const color = new THREE.Color();
  for (let k = 0; k < rings.length - 1; k++) {
    color.set(bandColors[Math.min(k, bandColors.length - 1)]);
    for (let j = 0; j < SEG; j++) {
      const v00 = P[k][j];
      const v01 = P[k][j + 1];
      const v10 = P[k + 1][j];
      const v11 = P[k + 1][j + 1];
      for (const v of [v00, v11, v10, v00, v01, v11]) {
        pos.push(v.x, v.y, v.z);
        col.push(color.r, color.g, color.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function grassTop() {
  const shape = new THREE.Shape();
  for (let j = 0; j <= 96; j++) {
    const a = (j / 96) * Math.PI * 2;
    const x = Math.cos(a) * R(a);
    const z = Math.sin(a) * R(a);
    j ? shape.lineTo(x, -z) : shape.moveTo(x, -z);
  }
  const g = new THREE.ShapeGeometry(shape, 24);
  g.rotateX(-Math.PI / 2);
  return g;
}

const ROOF = new THREE.CylinderGeometry(1, 1, 1, 3, 1)
  .rotateZ(Math.PI / 2)
  .rotateX(-Math.PI / 2)
  .translate(0, 0.5, 0)
  .toNonIndexed();
ROOF.computeVertexNormals();

function house({ w, h, d, wall, roof, hero = false }) {
  const g = new THREE.Group();
  const walls = mesh(new THREE.BoxGeometry(w, h, d), toon(wall));
  walls.position.y = h / 2;
  const roofH = Math.min(w, d) * 0.5;
  const r = mesh(ROOF, toon(roof));
  r.scale.set(w * 1.12, roofH / 1.5, (d * 1.14) / 1.732);
  r.position.y = h;
  g.add(walls, r);

  const winMat = hero ? new THREE.MeshBasicMaterial({ color: C.warm }) : toon(C.window);
  const cols = Math.max(1, Math.floor(w / 0.42));
  for (const sz of [1, -1]) {
    for (let i = 0; i < cols; i++) {
      const win = mesh(new THREE.PlaneGeometry(0.15, 0.19), winMat, { cast: false });
      win.position.set((i - (cols - 1) / 2) * (w / cols), h * 0.58, sz * (d / 2 + 0.004));
      if (sz < 0) win.rotation.y = Math.PI;
      g.add(win);
    }
  }
  const door = mesh(new THREE.PlaneGeometry(0.2, 0.34), toon(roof), { cast: false });
  door.position.set(w * 0.28, 0.17, d / 2 + 0.005);
  g.add(door);
  if (h > 0.7) {
    const chimney = mesh(new THREE.BoxGeometry(0.14, 0.34, 0.14), toon(C.walls[1]));
    chimney.position.set(-w * 0.25, h + roofH * 0.55, d * 0.12);
    g.add(chimney);
  }
  return g;
}

function tree(random, scale = 1, crowns = 1 + Math.floor(random() * 2)) {
  const g = new THREE.Group();
  const trunkH = 0.35 * scale;
  const trunk = mesh(new THREE.CylinderGeometry(0.05 * scale, 0.07 * scale, trunkH, 6), toon(C.trunk));
  trunk.position.y = trunkH / 2;
  g.add(trunk);
  for (let i = 0; i < crowns; i++) {
    const r = (0.38 + random() * 0.18) * scale * (1 - i * 0.18);
    const blob = mesh(new THREE.IcosahedronGeometry(r, 0), toon(C.trees[Math.floor(random() * C.trees.length)]));
    blob.position.set((random() - 0.5) * 0.25 * scale, trunkH + r * 0.8 + i * r * 0.9, (random() - 0.5) * 0.25 * scale);
    blob.rotation.set(random() * 3, random() * 3, random() * 3);
    g.add(blob);
  }
  return g;
}

function cloud(random, size) {
  const g = new THREE.Group();
  const n = 4 + Math.floor(random() * 3);
  for (let i = 0; i < n; i++) {
    const r = size * (0.5 + random() * 0.6);
    const puff = mesh(new THREE.IcosahedronGeometry(r, 1), toon(C.cloud), { cast: false, receive: false });
    puff.position.set((i - n / 2) * size * 0.75, random() * size * 0.4, (random() - 0.5) * size * 0.8);
    g.add(puff);
  }
  return g;
}

const waterShader = (opts = {}) =>
  new THREE.ShaderMaterial({
    transparent: !!opts.fall,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uWater: { value: new THREE.Color(C.water) },
      uDeep: { value: new THREE.Color(C.waterDeep) },
      uFoam: { value: new THREE.Color(C.foam) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uWater, uDeep, uFoam;
      varying vec2 vUv;
      ${noise}
      void main() {
        float across = abs(vUv.y - 0.5) * 2.0;
        ${
          opts.fall
            ? `
        float s = snoise(vec3(vUv.y * 5.0, vUv.x * 1.4 - uTime * 2.6, 0.0));
        vec3 col = mix(uWater, uFoam, step(0.15, s) * 0.85 + step(vUv.x, 0.35));
        float alpha = 1.0 - smoothstep(3.5, 7.0, vUv.x);
        gl_FragColor = vec4(col, alpha);`
            : `
        vec3 col = mix(uDeep, uWater, smoothstep(0.2, 0.9, across));
        float streak = step(0.6, snoise(vec3(vUv.x * 1.3 - uTime * 0.55, vUv.y * 5.0, uTime * 0.08)));
        float bank = step(0.82, across + 0.08 * snoise(vec3(vUv.x * 3.0 - uTime * 0.3, 0.0, 1.0)));
        col = mix(col, uFoam, max(streak * 0.85, bank));
        gl_FragColor = vec4(col, 1.0);`
        }
      }
    `,
  });

const ndVertex = /* glsl */ `
  varying vec3 vN;
  varying float vD;
  void main() {
    vec3 objectNormal = normal;
    vec3 transformed = position;
    #ifdef USE_INSTANCING
      objectNormal = mat3(instanceMatrix) * objectNormal;
      transformed = (instanceMatrix * vec4(transformed, 1.0)).xyz;
    #endif
    vN = normalize(normalMatrix * objectNormal);
    vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
    vD = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const outlineFragment = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tND;
  uniform vec2 uTexel;
  uniform vec2 uRes;
  uniform vec3 uInk;
  varying vec2 vUv;
  ${noise}
  void main() {
    vec3 base = texture2D(tColor, vUv).rgb;
    vec4 c = texture2D(tND, vUv);
    vec3 n0 = c.rgb * 2.0 - 1.0;
    float d0 = max(c.a, 1e-4);
    float de = 0.0;
    float ne = 0.0;
    float width = 1.6 + 0.6 * snoise(vec3(vUv * uRes / 60.0, 7.0));
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      vec4 s = texture2D(tND, vUv + vec2(cos(a), sin(a)) * uTexel * width);
      de = max(de, abs(s.a - c.a) / d0);
      ne = max(ne, 1.0 - dot(s.rgb * 2.0 - 1.0, n0));
    }
    float edge = max(smoothstep(0.018, 0.03, de), smoothstep(0.3, 0.42, ne));
    float breakup = snoise(vec3(vUv * uRes / 26.0, 3.0));
    edge *= smoothstep(-0.75, -0.5, breakup);
    edge *= 1.0 - smoothstep(0.55, 0.9, c.a);
    vec3 col = mix(base, uInk, edge * 0.9);
    col *= vec3(1.03, 1.02, 0.95);
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, 1.1);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createInkTown(renderer, labels) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 120);
  const random = rng(42);
  const FAR = 80;

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(100, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(C.skyTop) },
        uHorizon: { value: new THREE.Color(C.horizon) },
        uBelow: { value: new THREE.Color(C.skyBelow) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uHorizon, uBelow;
        varying vec3 vDir;
        void main() {
          float h = normalize(vDir).y;
          vec3 c = mix(uHorizon, uTop, smoothstep(0.0, 0.45, h));
          c = mix(c, uBelow, smoothstep(-0.04, -0.45, h));
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    }),
  );
  sky.layers.set(1);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  scene.add(new THREE.HemisphereLight('#d3ece6', '#7b9086', 1.35));
  const sun = new THREE.DirectionalLight('#fff0dc', 2.7);
  sun.position.set(8, 13, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  const island = new THREE.Group();
  scene.add(island);
  island.add(mesh(islandGeometry(), toon('#ffffff', { vertexColors: true }), { receive: false }));
  island.add(mesh(grassTop(), toon(C.grass), { cast: false }));

  // River: spring pond in the west, out over the eastern edge as a waterfall.
  const riverPts = [];
  for (let x = -5; x < 8; x += 0.1) {
    const p = new THREE.Vector3(x, 0, riverZ(x));
    riverPts.push(p);
    if (Math.hypot(p.x, p.z) > R(Math.atan2(p.z, p.x)) - 0.02) break;
  }
  const exit = riverPts[riverPts.length - 1];
  const exitDir = exit.clone().sub(riverPts[riverPts.length - 4]).setY(0).normalize();
  const water = waterShader();
  const fall = waterShader({ fall: true });
  island.add(mesh(ribbon(riverPts, (u) => 1.0 + u * 0.4, 0.012), toon(C.sand), { cast: false }));
  island.add(mesh(ribbon(riverPts, (u) => 0.62 + u * 0.35, 0.026), water, { cast: false, receive: false }));

  const fallPts = Array.from({ length: 34 }, (_, i) => {
    const s = i / 33;
    return exit.clone().addScaledVector(exitDir, 0.15 + Math.sqrt(s) * 0.9).setY(0.02 - Math.pow(s, 1.5) * 7);
  });
  const fallGeo = ribbon(fallPts, (u) => 0.95 + u * 0.6, undefined, { normals: false });
  island.add(mesh(fallGeo, fall, { cast: false, receive: false }));

  const source = new THREE.Vector3(-5, 0, riverZ(-5));
  const pondSand = mesh(new THREE.CircleGeometry(0.95, 24).rotateX(-Math.PI / 2), toon(C.sand), { cast: false });
  pondSand.position.copy(source).setY(0.013);
  const pond = mesh(new THREE.CircleGeometry(0.72, 24).rotateX(-Math.PI / 2), water, { cast: false, receive: false });
  pond.position.copy(source).setY(0.027);
  island.add(pondSand, pond);
  for (let i = 0; i < 6; i++) {
    const a = random() * Math.PI * 2;
    const rock = mesh(new THREE.DodecahedronGeometry(0.12 + random() * 0.16, 0), toon(C.rock));
    rock.position.set(source.x + Math.cos(a) * 1.0, 0.05, source.z + Math.sin(a) * 1.0);
    rock.rotation.set(random() * 3, random() * 3, random() * 3);
    island.add(rock);
  }

  // Road through town and over the bridge.
  const road = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.2, 0, -5.2),
    new THREE.Vector3(-0.4, 0, -2.6),
    new THREE.Vector3(0.4, 0, riverZ(0.4)),
    new THREE.Vector3(1.1, 0, 2.4),
    new THREE.Vector3(2.2, 0, 5.0),
  ]);
  const roadPts = road.getPoints(90);
  island.add(mesh(ribbon(roadPts, 0.5, 0.011), toon(C.road), { cast: false }));

  const bridge = new THREE.Group();
  const bridgeAt = new THREE.Vector3(0.4, 0, riverZ(0.4));
  const tan = road.getTangentAt(0.5);
  for (let i = 0; i < 9; i++) {
    const u = i / 8 - 0.5;
    const plank = mesh(new THREE.BoxGeometry(0.7, 0.07, 0.24), toon(C.wood));
    plank.position.set(0, 0.04 + Math.cos(u * Math.PI) * 0.22, u * 1.9);
    plank.rotation.x = -Math.sin(u * Math.PI) * 0.35;
    bridge.add(plank);
    if (i % 2 === 0) {
      for (const sx of [-0.33, 0.33]) {
        const post = mesh(new THREE.BoxGeometry(0.05, 0.28, 0.05), toon(C.wood));
        post.position.set(sx, plank.position.y + 0.16, u * 1.9);
        bridge.add(post);
      }
    }
  }
  bridge.position.copy(bridgeAt);
  bridge.rotation.y = Math.atan2(tan.x, tan.z);
  island.add(bridge);

  const distTo = (pts, x, z) => pts.reduce((m, p) => Math.min(m, Math.hypot(p.x - x, p.z - z)), Infinity);
  const placed = [];
  const free = (x, z, r) =>
    Math.hypot(x, z) < R(Math.atan2(z, x)) - 0.8 &&
    distTo(riverPts, x, z) > 1.0 + r * 0.4 &&
    distTo(roadPts, x, z) > 0.55 + r * 0.4 &&
    Math.hypot(x - source.x, z - source.z) > 1.4 &&
    placed.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + r);
  const place = (obj, x, z, r, rotY = random() * Math.PI * 2) => {
    obj.position.set(x, 0, z);
    obj.rotation.y = rotY;
    placed.push({ x, z, r });
    island.add(obj);
    return obj;
  };

  const hero = place(house({ w: 1.15, h: 0.95, d: 1.0, wall: C.walls[0], roof: C.red, hero: true }), -3.0, 0.7, 1.0, 0.5);
  const school = new THREE.Group();
  const schoolBody = mesh(new THREE.BoxGeometry(2.0, 0.85, 1.0), toon(C.walls[3]));
  schoolBody.position.y = 0.425;
  const schoolRoof = mesh(new THREE.BoxGeometry(2.14, 0.09, 1.14), toon(C.roofs[1]));
  schoolRoof.position.y = 0.89;
  school.add(schoolBody, schoolRoof);
  for (let i = 0; i < 4; i++) {
    const win = mesh(new THREE.PlaneGeometry(0.22, 0.26), toon(C.window), { cast: false });
    win.position.set(-0.7 + i * 0.47, 0.5, 0.505);
    school.add(win);
  }
  const pole = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.7, 6), toon(C.pole));
  pole.position.set(1.25, 0.85, 0.3);
  const flag = mesh(new THREE.PlaneGeometry(0.4, 0.24, 6, 1), toon(C.red, { side: THREE.DoubleSide }), { receive: false });
  flag.geometry.translate(0.2, 0, 0);
  flag.position.set(1.25, 1.55, 0.3);
  school.add(pole, flag);
  place(school, 2.6, -3.2, 1.4, -0.4);

  const bigTree = place(tree(random, 2.1, 3), -1.9, -2.9, 1.1);

  for (let tries = 0, made = 0; made < 9 && tries < 600; tries++) {
    const a = random() * Math.PI * 2;
    const rr = Math.sqrt(random()) * 5.2;
    const x = Math.cos(a) * rr;
    const z = Math.sin(a) * rr;
    if (!free(x, z, 0.75)) continue;
    const w = 0.7 + random() * 0.45;
    place(
      house({
        w,
        h: 0.55 + random() * 0.45,
        d: 0.65 + random() * 0.35,
        wall: C.walls[Math.floor(random() * C.walls.length)],
        roof: C.roofs[Math.floor(random() * C.roofs.length)],
      }),
      x,
      z,
      0.75,
    );
    made++;
  }
  for (let tries = 0, made = 0; made < 30 && tries < 900; tries++) {
    const a = random() * Math.PI * 2;
    const rr = Math.sqrt(random()) * 5.6;
    const x = Math.cos(a) * rr;
    const z = Math.sin(a) * rr;
    if (!free(x, z, 0.4)) continue;
    place(tree(random, 0.8 + random() * 0.5), x, z, 0.4);
    made++;
  }

  // Power line along the road; wires stay out of the outline pass.
  const poleTops = [];
  for (let i = 0; i < 5; i++) {
    const t = 0.08 + i * 0.21;
    const p = road.getPointAt(t);
    const tg = road.getTangentAt(t);
    const x = p.x - tg.z * 0.48;
    const z = p.z + tg.x * 0.48;
    const g = new THREE.Group();
    const post = mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.4, 6), toon(C.pole));
    post.position.y = 0.7;
    const bar = mesh(new THREE.BoxGeometry(0.36, 0.03, 0.03), toon(C.pole));
    bar.position.y = 1.3;
    g.add(post, bar);
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(tg.x, tg.z) + Math.PI / 2;
    island.add(g);
    poleTops.push(new THREE.Vector3(x, 1.3, z));
  }
  const wireMat = new THREE.LineBasicMaterial({ color: C.ink });
  for (let i = 0; i < poleTops.length - 1; i++) {
    const a = poleTops[i];
    const b = poleTops[i + 1];
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= 0.2;
    const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(16)), wireMat);
    wire.layers.set(1);
    island.add(wire);
  }

  const boat = mesh(paperBoatGeometry(), toon('#f8f4ea', { side: THREE.DoubleSide }), { receive: false });
  boat.scale.setScalar(0.17);
  island.add(boat);

  const clouds = new THREE.Group();
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + random() * 0.2;
    const r = 9.5 + random() * 7;
    const c = cloud(random, 0.7 + random() * 0.7);
    c.position.set(Math.cos(a) * r, -6.5 + random() * 1.4, Math.sin(a) * r);
    c.rotation.y = -a;
    clouds.add(c);
  }
  for (let i = 0; i < 6; i++) {
    const a = random() * Math.PI * 2;
    const c = cloud(random, 0.7 + random() * 0.5);
    c.position.set(Math.cos(a) * (13 + random() * 5), 2.5 + random() * 2.5, Math.sin(a) * (13 + random() * 5));
    clouds.add(c);
  }
  const mist = cloud(random, 1.1);
  mist.position.copy(fallPts[fallPts.length - 1]).y -= 0.6;
  clouds.add(mist);
  scene.add(clouds);

  const place3 = (obj, dy) => obj.position.clone().setY(obj.position.y + dy);
  const spots = [
    { at: place3(hero, 1.75), tab: 'HOME', color: '#c25959', title: 'NANDED', note: 'Maharashtra hometown — before the leave for Pune.' },
    { at: place3(school, 1.9), tab: 'SCHOOL', color: '#66bde6', title: 'YESHWANT MAHAVIDYALAYA', note: '12th Science · 2017 — 2019.' },
    { at: place3(bigTree, 2.8), tab: 'PLACE', color: '#8cc48c', title: 'FIRST MARKS', note: 'Drawing, design curiosity, the margins of notebooks.' },
    { at: bridgeAt.clone().setY(0.9), tab: 'CROSSING', color: '#f3c258', title: 'THE BRIDGE OUT', note: 'Toward VIIT Pune and mechanical engineering.' },
    { at: source.clone().setY(0.8), tab: 'SOURCE', color: '#66bde6', title: 'WHERE THE RIVER STARTS', note: 'Shantanu Khoraskar — the spring before the cities.' },
    { at: exit.clone().setY(0.6), tab: 'EDGE', color: '#de794e', title: 'LEAVE FOR PUNE', note: '2019 — BTech at Vishwakarma Institute of Information Technology.' },
  ].map((s) => ({
    ...s,
    label: labels.add({
      world: 'childhood',
      className: 'label-card',
      anchor: s.at,
      html: `<span class="pin"></span><div class="card"><span class="tab" style="--tab:${s.color}">${s.tab}</span><p>${s.title}</p><small>${s.note}</small></div>`,
    }),
  }));

  const colorRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const ndRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const ndMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uFar: { value: FAR } },
    vertexShader: ndVertex,
    fragmentShader: /* glsl */ `
      uniform float uFar;
      varying vec3 vN;
      varying float vD;
      void main() { gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, vD / uFar); }
    `,
  });
  const outlineUniforms = {
    tColor: { value: colorRT.texture },
    tND: { value: ndRT.texture },
    uTexel: { value: new THREE.Vector2() },
    uRes: { value: new THREE.Vector2() },
    uInk: { value: new THREE.Color(C.ink) },
  };
  const post = new THREE.Scene();
  post.add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: outlineUniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: outlineFragment,
      }),
    ),
  );
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const ndClear = new THREE.Color(0.5, 0.5, 1.0);
  const prevClear = new THREE.Color();

  const ptr = new THREE.Vector2();
  const target = new THREE.Vector3();
  let boatT = 0;
  const ease = (x) => 1 - Math.pow(1 - x, 3);

  return {
    name: 'childhood',
    tone: 0,
    scene,
    camera,
    playIntro() {},
    resize(w, h, dpr) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      colorRT.setSize(pw, ph);
      ndRT.setSize(pw, ph);
      outlineUniforms.uTexel.value.set(1 / pw, 1 / ph);
      outlineUniforms.uRes.value.set(pw, ph);
    },
    update(t, dt, local, pointer, interactive) {
      ptr.lerp(pointer, 0.04);
      const k = ease(THREE.MathUtils.clamp(local / 0.35, 0, 1));
      const az = -2.25 + local * 3.6 + t * 0.012 + ptr.x * 0.12;
      const elev = THREE.MathUtils.lerp(0.62, 0.4, k) + ptr.y * 0.04;
      const dist = THREE.MathUtils.lerp(27, 15, k);
      target.set(0, THREE.MathUtils.lerp(-1.8, -0.1, k), 0);
      camera.position.set(
        target.x + Math.cos(elev) * Math.sin(az) * dist,
        target.y + Math.sin(elev) * dist,
        target.z + Math.cos(elev) * Math.cos(az) * dist,
      );
      camera.lookAt(target);
      camera.updateMatrixWorld();
      sky.position.copy(camera.position);

      water.uniforms.uTime.value = t;
      fall.uniforms.uTime.value = t;
      clouds.rotation.y = t * 0.01;
      flag.rotation.y = Math.sin(t * 2.2) * 0.25;
      island.position.y = Math.sin(t * 0.5) * 0.06;

      boatT = (boatT + dt * 0.035) % 1;
      const fi = boatT * (riverPts.length - 1);
      const i0 = Math.floor(fi);
      const a = riverPts[i0];
      const b = riverPts[Math.min(i0 + 1, riverPts.length - 1)];
      boat.position.lerpVectors(a, b, fi - i0).setY(0.07 + Math.sin(t * 3) * 0.012);
      boat.rotation.set(0, Math.atan2(-(b.z - a.z), b.x - a.x), Math.sin(t * 2.4) * 0.06);
      boat.visible = boatT < 0.97;

      const camDir = new THREE.Vector2(camera.position.x, camera.position.z).normalize();
      for (const s of spots) {
        const toSpot = new THREE.Vector2(s.at.x, s.at.z).normalize();
        s.label.visible = interactive && local > 0.06 && camDir.dot(toSpot) > -0.1;
      }
    },
    render(r, out) {
      r.getClearColor(prevClear);
      const prevAlpha = r.getClearAlpha();
      camera.layers.enableAll();
      r.setRenderTarget(colorRT);
      r.render(scene, camera);

      camera.layers.set(0);
      scene.overrideMaterial = ndMat;
      r.shadowMap.autoUpdate = false;
      r.setClearColor(ndClear, 1);
      r.setRenderTarget(ndRT);
      r.render(scene, camera);
      r.shadowMap.autoUpdate = true;
      scene.overrideMaterial = null;
      camera.layers.enableAll();
      r.setClearColor(prevClear, prevAlpha);

      r.setRenderTarget(out);
      r.render(post, postCam);
    },
  };
}
