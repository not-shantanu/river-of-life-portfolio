import * as THREE from 'three';
import gsap from 'gsap';
import { CSM } from 'three/addons/csm/CSM.js';
import { createAtmospherePipe } from '../core/atmosphere.js';
import { SKY } from '../core/skyBaked.js';
import {
  LEN,
  heightTexture,
  heightBounds,
  paletteTexture,
  riverX,
  heightAt,
} from '../river/land.js';
import { SHADOWS } from '../core/flags.js';
import { CHAPTERS } from '../river/story.js';
import { createTerrain } from '../river/terrain.js';
import { createWater } from '../river/water.js';
import { createGrass } from '../river/grass.js';
import { createFlora, SHADOW_PROXY_LAYER } from '../river/flora.js';
import { createMotes, createBirds } from '../river/sky.js';
import { createLandmarks } from '../river/landmarks.js';
import { createOcean } from '../river/ocean.js';

// Physical sky units are dim; exposure brings them to display range in the compositor.
const EXPOSURE = 10;

export function createHub(renderer, labels) {
  const scene = new THREE.Scene();
  // Painterly depth haze on top of the physical aerial perspective; colour follows the sky light.
  scene.fog = new THREE.FogExp2('#dfe6ea', 0.0012);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 9000);
  camera.position.set(0, 18, 36);

  const shared = {
    uTime: { value: 0 },
    uHeight: { value: heightTexture },
    uHeightBounds: { value: heightBounds },
    uPalette: { value: paletteTexture },
    uLen: { value: LEN },
    uSunDir: { value: new THREE.Vector3(-0.55, 0.32, -0.75).normalize() },
    uSunColor: { value: new THREE.Color(1.6, 1.5, 1.35) },
    uSkyTop: { value: new THREE.Color(0.02, 0.04, 0.08) },
    uHorizon: { value: new THREE.Color(0.06, 0.06, 0.07) },
    uFog: { value: new THREE.Color('#d9d6cc') },
    // Irradiance / PI for unlit shaders that tint an albedo (river body, foam, ocean).
    uAmbient: { value: new THREE.Color(0.1, 0.1, 0.1) },
    // For effects authored in display space (motes) so they survive the exposure.
    uUnlit: { value: 1 / EXPOSURE },
  };

  const atmos = createAtmospherePipe(renderer, scene, camera);
  shared.uSkyCube = { value: atmos.skyCube };
  // Cascaded shadows when enabled, otherwise one plain sun.
  const sun = SHADOWS ? null : new THREE.DirectionalLight();
  if (sun) scene.add(sun, sun.target);
  const csm = !SHADOWS ? null : new CSM({
    camera,
    parent: scene,
    cascades: 3,
    maxFar: 360,
    mode: 'practical',
    shadowMapSize: 2048,
    lightDirection: new THREE.Vector3(0.5, -0.5, 0.5).normalize(),
    lightIntensity: 1,
    lightNear: 1,
    lightFar: 2400,
    lightMargin: 160,
  });
  if (csm) csm.fade = true;
  for (const l of csm ? csm.lights : []) {
    l.shadow.bias = -0.0002;
    l.shadow.normalBias = 0.05;
    l.shadow.camera.layers.enable(SHADOW_PROXY_LAYER);
  }

  scene.add(createTerrain(shared));
  const water = createWater(shared);
  scene.add(water.group);
  const landmarks = createLandmarks(labels);
  scene.add(landmarks.group);

  // Trees and stones keep clear of every city and of the bank in front of it.
  const avoid = landmarks.stations.flatMap((s) => [...(s.footprint ? [s.footprint] : []), [s.x, s.z + 12, 10]]);
  let grass = null;
  let motes = null;
  let birds = null;
  // Built after the first view is up, in this order.
  const details = [
    // Dense field like the Three.js/Blender ref — thick blades near camera.
    () => (grass = createGrass(shared, { count: 260000, size: 82 })),
    () => createFlora(shared, { avoid }),
    () => createOcean(shared).group,
    () => (motes = createMotes(shared, 1600, new THREE.Vector3(56, 18, 56))),
    () => (birds = createBirds(shared, 56)),
  ];

  // Cascaded shadows patch every lit material; keep each material's own shader hook and cache key.
  const patched = new WeakSet();
  function prepare(root) {
  const lit = new Set();
  root.traverse((o) => {
    const m = o.material;
    if (m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) && !patched.has(m)) lit.add(m);
  });
  lit.forEach((m) => {
    patched.add(m);
    // The sky-rendered environment is the only ambient light here, so it must be taken at full strength.
    m.envMapIntensity = 1;
    if (!csm) return;
    const own = m.onBeforeCompile;
    const key = m.customProgramCacheKey();
    csm.setupMaterial(m);
    const shadows = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      own.call(m, s, r);
      shadows.call(m, s, r);
    };
    m.customProgramCacheKey = () => `${key}|csm`;
  });
  }
  prepare(scene);

  // Compile for the HDR buffer the scene is really drawn into, so nothing is built twice.
  function compile(object) {
    renderer.setRenderTarget(atmos.target);
    const done = renderer.compileAsync(object, camera, scene);
    renderer.setRenderTarget(null);
    return done;
  }

  const look = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  let progress = 0;
  let introLift = 18;
  let activeChapter = null;

  const introTween = gsap.to(
    { v: 18 },
    {
      v: 0,
      duration: 2.8,
      ease: 'power3.out',
      paused: true,
      onUpdate() {
        introLift = this.targets()[0].v;
      },
    },
  );

  // One steady sky for the whole river (between Mumbai and Hyderabad), so its light is set once.
  shared.uSunDir.value.fromArray(SKY.sunDir);
  shared.uSunColor.value.fromArray(SKY.sunColor);
  shared.uSkyTop.value.fromArray(SKY.skyTop);
  shared.uHorizon.value.fromArray(SKY.horizon);
  shared.uAmbient.value.fromArray(SKY.ambient);
  shared.uFog.value.fromArray(SKY.air);
  scene.fog.color.copy(shared.uFog.value);
  csm?.lightDirection.copy(shared.uSunDir.value).negate();
  for (const l of csm ? csm.lights : [sun]) l.color.copy(shared.uSunColor.value);
  sun?.position.copy(shared.uSunDir.value).multiplyScalar(100);

  function haze(t) {
    const oceanAir = THREE.MathUtils.smoothstep(0.86, 1.0, t);
    scene.fog.density = (0.0011 + 0.0005 * Math.sin(t * Math.PI)) * (1.0 - oceanAir * 0.6);
  }

  // Straight down-river camera only — never yaws toward landmarks.
  function cameraFor(t, outPos, outLook) {
    const z = -t * LEN;
    const lookZ = z - 42;
    // The camera trails the scroll point, so it follows the channel where it actually is, not where z is.
    const camZ = z + 28;
    const x = riverX(camZ);
    const lx = riverX(lookZ);
    let clear = 0;
    for (const ox of [-14, -7, 0, 7, 14]) {
      for (const oz of [-48, -36, -28, -16]) {
        clear = Math.max(clear, heightAt(x + ox, camZ + oz));
      }
    }
    // Rise a bit over the ocean mouth so the horizon reads.
    const oceanLift = THREE.MathUtils.smoothstep(0.82, 1.0, t) * 4;
    // Low over the water, just high enough to see past the banks ahead.
    const elev = 6.5 + Math.min(4, clear * 0.08) + Math.sin(t * Math.PI) * 0.6 + oceanLift;
    outPos.set(x, elev + introLift, camZ);
    outPos.y = Math.max(outPos.y, clear * 0.55 + 4, heightAt(outPos.x, outPos.z) + 4);
    outLook.set(lx, 1.6 + introLift * 0.08 - oceanLift * 0.15, lookZ);
    return z;
  }

  return {
    name: 'hub',
    tone: 0,
    exposure: EXPOSURE,
    scene,
    camera,
    atmos,
    csm,
    shared,
    chapters: CHAPTERS,
    landmarks,
    compile: () => Promise.all([compile(scene), atmos.compilePasses()]),
    async addDetails(pause) {
      for (const build of details) {
        await pause();
        const object = build();
        prepare(object);
        await compile(object);
        scene.add(object);
      }
    },
    get progress() {
      return progress;
    },
    get activeChapter() {
      return activeChapter;
    },
    playIntro() {
      introLift = 18;
      introTween.restart();
    },
    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      csm?.updateFrustums();
      atmos.setSize(w, h);
    },
    update(t, dt, riverT) {
      progress = riverT;
      shared.uTime.value = t;
      haze(riverT);

      const camZ = cameraFor(riverT, camPos, look);
      // Slow ease along the river path only (no bank turn).
      camera.position.lerp(camPos, 1 - Math.exp(-dt * 1.55));
      const lookNow = camera.userData.lookTarget ?? (camera.userData.lookTarget = look.clone());
      lookNow.lerp(look, 1 - Math.exp(-dt * 1.8));
      camera.lookAt(lookNow);
      camera.updateMatrixWorld();
      csm?.update();
      atmos.update(t);

      grass?.update(camera.position.x, camera.position.z);
      motes?.update(camera.position, renderer.getPixelRatio());
      birds?.update(camera.position, renderer.getPixelRatio());

      const near = landmarks.nearest(camZ, 60);
      activeChapter = near && Math.abs(camZ - near.z) < 48 ? near.chapter : null;

      // Keep 3D landmarks clear — chapter info lives in the bottom ENTER CTA.
      landmarks.stations.forEach((s) => {
        s.label.visible = false;
      });

      return { activeChapter, nearStation: near };
    },
    render() {
      return atmos.render();
    },
  };
}
