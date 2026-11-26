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
import { createSky, createMotes } from '../river/sky.js';
import { createLandmarks } from '../river/landmarks.js';

export function createHub(renderer, labels) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#d9d6cc', 0.007);
  // Soft studio env so stone / windows / water catch realistic reflections.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;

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

  const hemi = new THREE.HemisphereLight('#cfe0ee', '#6f6a4c', 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffd7a6', 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 220;
  sun.shadow.camera.left = -90;
  sun.shadow.camera.right = 90;
  sun.shadow.camera.top = 90;
  sun.shadow.camera.bottom = -90;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  scene.add(sun.target);

  const sky = createSky(shared);
  scene.add(sky);
  scene.add(createTerrain(shared));
  const water = createWater(shared);
  scene.add(water.group);
  const grass = createGrass(shared, { count: 120000, size: 70 });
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

  const motes = createMotes(shared);
  scene.add(motes);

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
    scene.fog.density = 0.0048 + 0.0022 * Math.sin(t * Math.PI);
    hemi.color.copy(mood.hemiSky);
    hemi.groundColor.copy(mood.hemiGround);
    hemi.intensity = mood.hemiI;
    sun.color.copy(mood.sun);
    sun.intensity = mood.sunI;
  }

  function cameraFor(t, outPos, outLook, bias = null) {
    const z = -t * LEN;
    const lookZ = z - 42;
    const x = riverX(z);
    let lx = riverX(lookZ);
    let ly = 1.2;
    // Ease look toward the active city so landmarks read in frame.
    if (bias) {
      const k = bias.pull;
      lx = lx * (1 - k) + bias.x * k;
      ly = ly * (1 - k) + bias.y * k;
    }
    let clear = 0;
    for (const ox of [-14, -7, 0, 7, 14]) {
      for (const oz of [-20, -8, 0, 12]) {
        clear = Math.max(clear, heightAt(x + ox, z + oz));
      }
    }
    const elev = 13 + Math.min(8, clear * 0.12) + Math.sin(t * Math.PI) * 1.2;
    outPos.set(x, elev + introLift, z + 28);
    outPos.y = Math.max(outPos.y, clear + 7.5, heightAt(outPos.x, outPos.z) + 6);
    outLook.set(lx, ly + introLift * 0.08, lookZ);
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

      const preview = landmarks.nearest(-riverT * LEN + 14, 110);
      let bias = null;
      let closeLift = 0;
      if (preview) {
        const dist = Math.abs(-riverT * LEN - preview.z);
        const pull = THREE.MathUtils.smoothstep(110, 10, dist) * 0.85;
        bias = { x: preview.x, y: preview.y + 10, pull };
        // Ease closer / lower when a city fills the view.
        closeLift = THREE.MathUtils.smoothstep(80, 18, dist) * 1.5;
      }

      const camZ = cameraFor(riverT, camPos, look, bias);
      camPos.y += closeLift;
      if (preview && bias?.pull > 0.4) {
        // Slide toward the bank and pull in so the arch reads head-on.
        camPos.x = THREE.MathUtils.lerp(camPos.x, preview.x * 0.45 + riverX(camZ) * 0.55, 0.65);
        camPos.z = THREE.MathUtils.lerp(camPos.z, preview.z + 42, 0.4);
        look.x = THREE.MathUtils.lerp(look.x, preview.x, 0.7);
        look.y = preview.y + 5;
        look.z = preview.z + 2;
      }
      // Slow camera ease — heavy cinematic travel, not twitchy.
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
