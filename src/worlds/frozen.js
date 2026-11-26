import * as THREE from 'three';
import gsap from 'gsap';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { fbm2, rng } from '../lib/jsnoise.js';
import { frostHaloTexture, frostNormalMap, iceSurfaceTexture } from '../core/textures.js';
import { lightformerEnvironment } from '../core/env.js';
import { growCrystals } from '../core/crystals.js';
import { makeKey, makeBoat, makePencil, makeCompass } from '../core/props.js';

const FOG = new THREE.Color('#97a0b0');
const CHANNEL = 3.0;
const meander = (z) => Math.sin(z * 0.07) * 3.2 + Math.sin(z * 0.023 + 0.8) * 2.0;
const smooth = THREE.MathUtils.smoothstep;

export const MEMORIES = [
  {
    id: 'MEMORY_01',
    title: 'THE HOUSE KEY',
    chapter: 'CH.01 — SOURCE',
    meta: 'AGE 0–6 · TEMP −4°C · DEPTH 1.2M',
    prompt: 'Where were you born? Describe one sound, one smell and one view from the house this key opened.',
    make: makeKey,
    scale: 0.95,
    size: [1.7, 1.5, 1.4],
    z: -12,
    side: 1,
  },
  {
    id: 'MEMORY_02',
    title: 'PAPER BOAT',
    chapter: 'CH.02 — STREAM',
    meta: 'AGE 7 · TEMP −3°C · DEPTH 0.8M',
    prompt: 'What did you make with your own hands as a kid, and where did it drift?',
    make: makeBoat,
    scale: 0.72,
    size: [1.9, 1.6, 1.5],
    z: -26,
    side: -1,
  },
  {
    id: 'MEMORY_03',
    title: 'THE FIRST PENCIL',
    chapter: 'CH.05 — CONFLUENCE',
    meta: 'AGE 16 · TEMP −6°C · DEPTH 1.6M',
    prompt: 'The exact moment design clicked. Where were you, and what were you looking at?',
    make: makePencil,
    scale: 0.95,
    size: [1.45, 2.0, 1.4],
    z: -40,
    side: 1,
  },
  {
    id: 'MEMORY_04',
    title: 'COMPASS',
    chapter: 'CH.07 — OCEAN',
    meta: 'NOW → · TEMP −1°C · DEPTH 0.4M',
    prompt: 'Where are you heading? What kind of work, which people, which places?',
    make: makeCompass,
    scale: 1.05,
    size: [1.8, 1.4, 1.6],
    z: -54,
    side: -1,
  },
];

function terrainGeometry() {
  const g = new THREE.PlaneGeometry(80, 140, 400, 340);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, -50);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dist = Math.abs(x - meander(z));
    const bank = smooth(dist, CHANNEL, CHANNEL + 3.5);
    const dunes = Math.max(0, fbm2(x * 0.05, z * 0.05)) * 6 + Math.max(0, dist - CHANNEL) * 0.12;
    const ripples = 0.05 * Math.sin((x * 0.8 + z * 0.3) * 3 + fbm2(x * 0.25, z * 0.25) * 5);
    const h = bank * (1.1 + dunes + ripples) - 0.25 * (1 - bank);
    pos.setY(i, h);
  }
  g.computeVertexNormals();
  return g;
}

function mountains(material, random) {
  const group = new THREE.Group();
  for (let k = 0; k < 9; k++) {
    const g = new THREE.ConeGeometry(14 + random() * 16, 12 + random() * 16, 9, 5).toNonIndexed();
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const s = 1.6 * (0.5 - y / 30);
      pos.setX(i, pos.getX(i) + fbm2(pos.getX(i) * 0.2, y * 0.2) * s * 2);
      pos.setZ(i, pos.getZ(i) + fbm2(pos.getZ(i) * 0.2, y * 0.2 + 9) * s * 2);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    const side = k % 2 ? 1 : -1;
    m.position.set(side * (16 + random() * 34), 2, -95 - random() * 45);
    m.rotation.y = random() * Math.PI;
    group.add(m);
  }
  return group;
}

function skyDome(sunDir) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#6c7789') },
        uHorizon: { value: FOG },
        uSun: { value: new THREE.Color('#ffd7ad') },
        uSunDir: { value: sunDir },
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
        uniform vec3 uTop, uHorizon, uSun, uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = mix(uHorizon, uTop, pow(clamp(d.y, 0.0, 1.0), 0.55));
          float s = max(dot(d, normalize(uSunDir)), 0.0);
          c += uSun * (pow(s, 32.0) * 0.9 + pow(s, 5.0) * 0.18);
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    }),
  );
}

function snowfall(count = 2600) {
  const geo = new THREE.BufferGeometry();
  const r = new Float32Array(count * 3).map(() => Math.random());
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(r, 3));
  const uniforms = { uTime: { value: 0 }, uPR: { value: 1 }, uCam: { value: new THREE.Vector3() } };
  const points = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime, uPR;
        uniform vec3 uCam;
        attribute vec3 aRand;
        varying float vA;
        void main() {
          vec3 box = vec3(26.0, 9.0, 26.0);
          vec3 p = aRand * box;
          p.y = mod(p.y - uTime * (0.25 + aRand.x * 0.35), box.y) - 0.3;
          p.x += sin(uTime * 0.4 + aRand.z * 30.0) * 0.5 + uTime * 0.2;
          p.xz = mod(p.xz - uCam.xz + box.xz * 0.5, box.xz) + uCam.xz - box.xz * 0.5;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uPR * (14.0 + aRand.y * 22.0) / -mv.z;
          vA = smoothstep(0.4, 2.0, -mv.z) * (1.0 - smoothstep(9.0, 15.0, -mv.z));
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(vec3(1.0), smoothstep(0.5, 0.1, r) * vA * 0.85);
        }
      `,
    }),
  );
  points.frustumCulled = false;
  return { points, uniforms };
}

export function createFrozen(renderer, labels) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG, 9, 90);
  scene.environment = lightformerEnvironment(renderer, {
    background: '#8a93a3',
    formers: [
      { color: '#ffffff', intensity: 2.4, position: [0, 9, 0], scale: [12, 12] },
      { color: '#ffffff', intensity: 3.5, position: [7, 1, 3], scale: [0.7, 9] },
      { color: '#ffffff', intensity: 3.5, position: [-7, 1, 3], scale: [0.7, 9] },
      { color: '#dfe9ff', intensity: 2.0, position: [0, 2, 9], scale: [9, 1.2] },
      { color: '#ffcf9e', intensity: 4.0, position: [-7, 3, -8], scale: [3, 3], shape: 'circle' },
    ],
  });
  scene.environmentIntensity = 1.1;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
  const random = rng(11);

  const sunOffset = new THREE.Vector3(-22, 7, -9);
  const sky = skyDome(sunOffset.clone().normalize());
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  scene.add(new THREE.HemisphereLight('#c7d0de', '#5f6a7d', 0.75));
  const sun = new THREE.DirectionalLight('#ffe4c6', 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const frostNormal = frostNormalMap();
  const snowNormal = frostNormal.clone();
  snowNormal.repeat.set(26, 46);
  snowNormal.needsUpdate = true;
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#d3d9e2',
    roughness: 0.9,
    envMapIntensity: 0.5,
    normalMap: snowNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
  });
  const terrain = new THREE.Mesh(terrainGeometry(), snowMat);
  terrain.castShadow = true;
  terrain.receiveShadow = true;
  scene.add(terrain);
  scene.add(mountains(new THREE.MeshStandardMaterial({ color: '#d0d6df', roughness: 1, flatShading: true, envMapIntensity: 0.5 }), random));

  const iceTex = iceSurfaceTexture(renderer);
  iceTex.repeat.set(3, 12);
  const river = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 140),
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: iceTex,
      roughness: 0.32,
      clearcoat: 1,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.1,
    }),
  );
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, -0.04, -50);
  river.receiveShadow = true;
  scene.add(river);

  const snow = snowfall();
  scene.add(snow.points);

  const haloTex = frostHaloTexture();
  const blocks = MEMORIES.map((m, k) => {
    const [w, h, d] = m.size;
    const group = new THREE.Group();
    group.position.set(meander(m.z) + m.side * 1.3, h / 2 - 0.55, m.z);

    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshStandardMaterial({ map: haloTex, transparent: true, opacity: 0.7, depthWrite: false, roughness: 0.9 }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.scale.set(w * 2.3, d * 2.3, 1);
    halo.position.set(group.position.x, -0.02, m.z);
    halo.receiveShadow = true;
    scene.add(halo);
    group.rotation.set((random() - 0.5) * 0.16, (random() - 0.5) * 1.2, (random() - 0.5) * 0.12);

    const ice = new THREE.Mesh(
      new RoundedBoxGeometry(w, h, d, 5, 0.11),
      new THREE.MeshPhysicalMaterial({
        color: '#f1fafc',
        transmission: 1,
        thickness: 1.4,
        roughness: 0.09,
        ior: 1.31,
        dispersion: 2.5,
        attenuationColor: new THREE.Color('#a6d4df'),
        attenuationDistance: 2.4,
        normalMap: frostNormal,
        normalScale: new THREE.Vector2(0.12, 0.12),
        specularIntensity: 1,
        envMapIntensity: 1.3,
      }),
    );
    ice.userData.index = k;
    group.add(ice);

    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#f3f9fc',
      roughness: 0.22,
      flatShading: true,
      emissive: new THREE.Color('#ffb46b'),
      emissiveIntensity: 0,
    });
    const matrices = growCrystals(new THREE.Vector3(w / 2, h / 2, d / 2), rng(100 + k * 17), { max: 120, cavity: 0.75 });
    const crystals = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), crystalMat, matrices.length);
    matrices.forEach((mat, i) => crystals.setMatrixAt(i, mat));
    group.add(crystals);

    const object = m.make();
    object.scale.multiplyScalar(m.scale);
    group.add(object);

    const glow = new THREE.PointLight('#ffb46b', 0, 1.8, 2);
    glow.position.y = 0.15;
    group.add(glow);
    scene.add(group);

    const label = labels.add({
      world: 0,
      className: 'label-ice',
      anchor: new THREE.Vector3(),
      html: `
        <span class="dot"></span><span class="leader"></span>
        <div class="label-body mono">
          <p data-scramble>${m.id}</p>
          <p class="l-title" data-scramble>${m.title}</p>
          <p class="dim" data-scramble>${m.chapter}</p>
          <p class="dim" data-scramble>${m.meta}</p>
          <p class="l-cta">[ CLICK TO THAW ]</p>
        </div>`,
    });

    return { group, ice, crystalMat, glow, object, label, size: m.size, side: m.side, heat: 0 };
  });

  const stations = [
    {
      pos: new THREE.Vector3(meander(12), 5.5, 15),
      look: new THREE.Vector3(meander(-16), 0.2, -16),
    },
    ...blocks.map((b) => {
      const p = b.group.position;
      return {
        pos: new THREE.Vector3(p.x - b.side * 2.3, 1.3, p.z + 4.4),
        look: new THREE.Vector3(p.x, p.y + 0.05, p.z),
      };
    }),
  ];

  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const right = new THREE.Vector3();
  const ptr = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  const state = { intro: 1, focus: 0, hovered: -1, active: -1, focused: -1 };
  const iceMeshes = blocks.map((b) => b.ice);

  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  return {
    name: 'frozen',
    tone: 1,
    scene,
    camera,
    memories: MEMORIES,
    playIntro() {
      gsap.fromTo(state, { intro: 1 }, { intro: 0, duration: 4.2, ease: 'power3.inOut' });
    },
    focus(index) {
      state.focused = index;
      gsap.to(state, { focus: index >= 0 ? 1 : 0, duration: 1.4, ease: 'power3.inOut' });
    },
    resize(w, h, dpr) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      snow.uniforms.uPR.value = dpr;
    },
    pick(ndc) {
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects(iceMeshes, false)[0];
      return hit ? hit.object.userData.index : -1;
    },
    update(t, dt, local, pointer, interactive) {
      const n = stations.length;
      const f = THREE.MathUtils.clamp(local, 0, 1) * (n - 1);
      const i = Math.min(Math.floor(f), n - 2);
      const e = ease(f - i);
      pos.lerpVectors(stations[i].pos, stations[i + 1].pos, e);
      look.lerpVectors(stations[i].look, stations[i + 1].look, e);

      const nearest = Math.round(f);
      const dwell = 1 - Math.min(1, Math.abs(f - nearest) * 3.5);
      state.active = nearest > 0 && dwell > 0.5 ? nearest - 1 : -1;

      if (state.focused >= 0) {
        const s = stations[state.focused + 1];
        pos.lerp(s.pos, state.focus);
        look.lerp(s.look, state.focus);
        pos.lerp(look, 0.4 * state.focus);
      }

      ptr.lerp(pointer, 0.05);
      camera.position.copy(pos);
      camera.position.y += state.intro * 9;
      camera.lookAt(look);
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      camera.position.addScaledVector(right, ptr.x * 0.35);
      camera.position.y += ptr.y * 0.2;
      camera.lookAt(look.x, look.y + state.intro * 2, look.z);
      camera.updateMatrixWorld();

      state.hovered = interactive && state.focused < 0 ? this.pick(pointer) : -1;

      blocks.forEach((b, k) => {
        const target = (k === state.active ? 1 : 0) * (k === state.hovered ? 1.5 : 1) + (k === state.focused ? 0.8 : 0);
        b.heat += (target - b.heat) * Math.min(1, dt * 3);
        b.glow.intensity = b.heat * 2.2;
        b.crystalMat.emissiveIntensity = b.heat * 0.22;
        b.object.rotation.y += dt * 0.15 * b.heat;
        if (b.object.userData.needle) b.object.userData.needle.rotation.y = Math.sin(t * 1.3) * 0.5 * b.heat;

        const [w, h] = b.size;
        b.label.anchor.copy(b.group.position).addScaledVector(right, w * 0.55).y += h * 0.42;
        b.label.visible = interactive && k === state.active && state.focused < 0;
      });

      sun.position.copy(look).add(sunOffset);
      sun.target.position.copy(look);
      sun.target.updateMatrixWorld();
      sky.position.copy(camera.position);
      snow.uniforms.uTime.value = t;
      snow.uniforms.uCam.value.copy(camera.position);
      return state;
    },
    render(r, target) {
      r.setRenderTarget(target);
      r.render(scene, camera);
    },
  };
}
