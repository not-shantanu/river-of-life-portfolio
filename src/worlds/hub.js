import * as THREE from 'three';
import gsap from 'gsap';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  LEN,
  heightTexture,
  heightBounds,
  paletteTexture,
  moodAt,
  riverX,
  heightAt,
} from '../river/land.js';
import { CHAPTERS } from '../river/story.js';
import { createTerrain } from '../river/terrain.js';
import { createWater } from '../river/water.js';
import { createGrass } from '../river/grass.js';
import { createFlora } from '../river/flora.js';
import { createSky, createMotes, createBirds } from '../river/sky.js';
import { createLandmarks } from '../river/landmarks.js';
import { createOcean } from '../river/ocean.js';

export function createHub(renderer, labels) {
  const scene = new THREE.Scene();
  // Soft aerial haze — Blender-panel clarity, not muddy soup.
  scene.fog = new THREE.FogExp2('#dfe6ea', 0.0026);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.1).texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 1400);
  camera.position.set(0, 18, 36);

  const shared = {
    uTime: { value: 0 },
    uHeight: { value: heightTexture },
    uHeightBounds: { value: heightBounds },
    uPalette: { value: paletteTexture },
    uLen: { value: LEN },
    uSunDir: { value: new THREE.Vector3(-0.55, 0.32, -0.75).normalize() },
    uSunColor: { value: new THREE.Color('#ffd7a6') },
    uSkyTop: { value: new THREE.Color('#7fa9c9') },
    uHorizon: { value: new THREE.Color('#f3d2b0') },
    uFog: { value: new THREE.Color('#d9d6cc') },
  };

  const hemi = new THREE.HemisphereLight('#d8e8f4', '#7a8a5a', 1.15);
  scene.add(hemi);
  const fill = new THREE.DirectionalLight('#b8d0e8', 0.45);
  fill.position.set(-40, 30, 20);
  scene.add(fill);
  const sun = new THREE.DirectionalLight('#ffe2b0', 2.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 260;
  sun.shadow.camera.left = -100;
  sun.shadow.camera.right = 100;
  sun.shadow.camera.top = 100;
  sun.shadow.camera.bottom = -100;
  sun.shadow.bias = -0.00015;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 2.5;
  scene.add(sun);
  scene.add(sun.target);

  const sky = createSky(shared);
  scene.add(sky);
  scene.add(createTerrain(shared));
  const water = createWater(shared);
  scene.add(water.group);
  // Dense field like the Three.js/Blender ref — thick blades near camera.
  const grass = createGrass(shared, { count: 260000, size: 82 });
  scene.add(grass);

  const avoid = CHAPTERS.flatMap((ch) => {
    const z = -ch.t * LEN - 10;
    const x = riverX(z) + ch.side * 12;
    const r = ch.id === 'mumbai' || ch.id === 'hyderabad' ? 36 : 22;
    return [
      [x, z, r],
      [x, z + 12, r * 0.7],
    ];
  });
  scene.add(createFlora(shared, { avoid }));

  const landmarks = createLandmarks(labels);
  scene.add(landmarks.group);

  const ocean = createOcean(shared);
  scene.add(ocean.group);

  const motes = createMotes(shared, 1600, new THREE.Vector3(56, 18, 56));
  scene.add(motes);
  const birds = createBirds(shared, 56);
  scene.add(birds);

  const mood = {};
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

  function applyMood(t) {
    moodAt(t, mood);
    shared.uSkyTop.value.copy(mood.skyTop);
    shared.uHorizon.value.copy(mood.horizon);
    shared.uFog.value.copy(mood.fog);
    shared.uSunColor.value.copy(mood.sun);
    shared.uSunDir.value.fromArray(mood.sunDir).normalize();
    scene.fog.color.copy(mood.fog);
    const oceanAir = THREE.MathUtils.smoothstep(0.86, 1.0, t);
    scene.fog.density = (0.0022 + 0.0010 * Math.sin(t * Math.PI)) * (1.0 - oceanAir * 0.72);
    hemi.color.copy(mood.hemiSky);
    hemi.groundColor.copy(mood.hemiGround);
    hemi.intensity = mood.hemiI;
    sun.color.copy(mood.sun);
    sun.intensity = mood.sunI;
  }

  // Straight down-river camera only — never yaws toward landmarks.
  function cameraFor(t, outPos, outLook) {
    const z = -t * LEN;
    const lookZ = z - 42;
    const x = riverX(z);
    const lx = riverX(lookZ);
    let clear = 0;
    for (const ox of [-14, -7, 0, 7, 14]) {
      for (const oz of [-20, -8, 0, 12]) {
        clear = Math.max(clear, heightAt(x + ox, z + oz));
      }
    }
    // Rise a bit over the ocean mouth so the horizon reads.
    const oceanLift = THREE.MathUtils.smoothstep(0.82, 1.0, t) * 6;
    const elev = 13 + Math.min(8, clear * 0.12) + Math.sin(t * Math.PI) * 1.2 + oceanLift;
    outPos.set(x, elev + introLift, z + 28);
    outPos.y = Math.max(outPos.y, clear + 7.5, heightAt(outPos.x, outPos.z) + 6);
    outLook.set(lx, 1.0 + introLift * 0.08 - oceanLift * 0.15, lookZ);
    return z;
  }

  return {
    name: 'hub',
    tone: 0,
    scene,
    camera,
    chapters: CHAPTERS,
    landmarks,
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
    },
    update(t, dt, riverT) {
      progress = riverT;
      shared.uTime.value = t;
      applyMood(riverT);

      const camZ = cameraFor(riverT, camPos, look);
      // Slow ease along the river path only (no bank turn).
      camera.position.lerp(camPos, 1 - Math.exp(-dt * 1.55));
      const lookNow = camera.userData.lookTarget ?? (camera.userData.lookTarget = look.clone());
      lookNow.lerp(look, 1 - Math.exp(-dt * 1.8));
      camera.lookAt(lookNow);
      // Sky dome must travel with the camera or the top of the frame goes black past ~400m.
      sky.position.copy(camera.position);

      sun.position.copy(camera.position).addScaledVector(shared.uSunDir.value, 80);
      sun.target.position.copy(look);
      sun.target.updateMatrixWorld();

      grass.update(camera.position.x, camera.position.z);
      landmarks.update(t, camZ);
      motes.update(camera.position, renderer.getPixelRatio());
      birds.update(camera.position, renderer.getPixelRatio());

      const near = landmarks.nearest(camZ, 60);
      activeChapter = near && Math.abs(camZ - near.z) < 48 ? near.chapter : null;

      // Keep 3D landmarks clear — chapter info lives in the bottom ENTER CTA.
      landmarks.stations.forEach((s) => {
        s.label.visible = false;
      });

      return { activeChapter, nearStation: near };
    },
    render(r, target) {
      r.setRenderTarget(target);
      r.clear();
      r.render(scene, camera);
    },
  };
}
