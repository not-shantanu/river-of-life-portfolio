import * as THREE from 'three';
import { stopFor } from '../ui.js';
import { CSM } from 'three/addons/csm/CSM.js';
import { createSky, airGLSL } from '../core/sky.js';
import { retry } from '../core/net.js';
import { createPipeline } from '../core/pipeline.js';
import { LEN, heightTexture, heightBounds, paletteTexture, shadeTexture, paintShade, riverX, heightAt } from '../river/land.js';
import { CHAPTERS, WATERS, EXPOSURES } from '../river/story.js';
import { createTerrain } from '../river/terrain.js';
import { createWater } from '../river/water.js';
import { createGrass } from '../river/grass.js';
import { createForest, SHADOW_PROXY_LAYER } from '../river/forest.js';
import { createBirds } from '../river/birds.js';
import { createLandmarks } from '../river/landmarks.js';
import { createCoast } from '../river/coast.js';
import { createBoat } from '../river/boat.js';

const { smoothstep, lerp, clamp } = THREE.MathUtils;

async function loadTextures(renderer, small) {
  const loader = new THREE.TextureLoader();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const one = async (file, srgb) => {
    const t = await retry(() => loader.loadAsync(`./tex/${file}`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = aniso;
    return t;
  };
  const [ground, groundN, rock, rockN, water, noise] = await Promise.all([
    one(small ? 'ground-m.webp' : 'ground.webp', true),
    one('ground-n.webp'),
    one(small ? 'rock-m.webp' : 'rock.webp', true),
    one('rock-n.webp'),
    one('water.webp'),
    one('noise.png'),
  ]);
  return { ground, groundN, rock, rockN, water, noise };
}

/** Position along the chapters: 0 at the first, 1 at the second and so on, clamped at both ends. */
export function chapterPosition(t) {
  if (t <= CHAPTERS[0].t) return 0;
  for (let i = 0; i < CHAPTERS.length - 1; i++) if (t < CHAPTERS[i + 1].t) return i + (t - CHAPTERS[i].t) / (CHAPTERS[i + 1].t - CHAPTERS[i].t);
  return CHAPTERS.length - 1;
}

export async function createHub(renderer, quality, onStep = () => {}) {
  const breathe = () => new Promise((r) => setTimeout(r));
  const [sky, tex] = await Promise.all([createSky(renderer, { small: !!quality.small }), loadTextures(renderer, !!quality.small)]);
  await onStep('Carving the riverbed', 0.3);

  const scene = new THREE.Scene();
  const waterScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 1, 0.35, 5000);
  const pipe = createPipeline(renderer, camera, quality, sky);

  const shared = {
    ...sky.uniforms,
    uTime: { value: 0 },
    uHeight: { value: heightTexture },
    uHeightBounds: { value: heightBounds },
    uPalette: { value: paletteTexture },
    uLen: { value: LEN },
    uShade: { value: shadeTexture },
    uNoise: { value: tex.noise },
  };

  const csm = new CSM({
    camera,
    parent: scene,
    cascades: quality.cascades,
    maxFar: 210,
    mode: 'practical',
    shadowMapSize: quality.shadow,
    lightDirection: new THREE.Vector3(0.5, -0.5, 0.5).normalize(),
    lightIntensity: 1,
    lightNear: 1,
    lightFar: 1200,
    lightMargin: 120,
  });
  csm.fade = true;
  csm.lights.forEach((l) => {
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.06;
    l.shadow.camera.layers.enable(SHADOW_PROXY_LAYER);
    l.shadow.autoUpdate = false;
  });

  const landmarks = createLandmarks();
  scene.add(landmarks.group);
  const avoid = landmarks.stations.filter((s) => s.footprint).flatMap((s) => [s.footprint, [s.x, s.z + 12, 9]]);
  landmarks.stations.forEach((s) => {
    if (!s.footprint) return;
    const [x, z, r] = s.footprint;
    paintShade(x, z, r * 1.25, { dark: 0.32, worn: 0.9 });
    paintShade(s.x, s.z + 12, 10, { worn: 0.7 });
  });
  await breathe();

  const terrain = createTerrain(shared, tex);
  scene.add(terrain);
  await onStep('Planting the banks', 0.5);

  const forest = createForest(renderer, shared, tex, quality, { avoid, sight: landmarks.stations.filter((s) => s.footprint) });
  scene.add(forest);
  await breathe();
  const grass = createGrass(shared, quality.grass);
  scene.add(grass);
  const coast = createCoast(tex);
  scene.add(coast);
  const boat = createBoat(shared);
  scene.add(boat.mesh);
  scene.add(sky.mesh);
  const birds = createBirds(shared);
  scene.add(birds.mesh);

  const water = createWater(shared, tex, pipe, quality);
  waterScene.add(water);
  water.material.uniforms.uBoat.value = boat.wake;
  await onStep('Lighting the sky', 0.7);

  scene.environmentIntensity = 1.65;

  /* Every lit material gets cascaded shadows and the same air between it and the camera. */
  const lit = new Set();
  scene.traverse((o) => o.material?.isMeshStandardMaterial && lit.add(o.material));
  // With the sun ahead of you, faces turned towards you live on skylight and bounce. Buildings get more
  // of it than plants do, as pale stone and plaster really would above bright sand and water.
  const stone = new Set();
  [landmarks.group, coast].forEach((g) => g.traverse((o) => o.material && stone.add(o.material)));
  const airUniforms = { uHorizonTex: sky.uniforms.uHorizonTex, uAir: sky.uniforms.uAir };
  lit.forEach((m) => {
    const own = m.onBeforeCompile;
    const key = m.customProgramCacheKey();
    csm.setupMaterial(m);
    const shadows = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      own.call(m, s, r);
      shadows.call(m, s, r);
      Object.assign(s.uniforms, airUniforms);
      if (stone.has(m)) {
        s.uniforms.uSunBounce = sky.uniforms.uSunColor;
        s.fragmentShader = s.fragmentShader
          .replace('void main() {', 'uniform vec3 uSunBounce;\nvoid main() {')
          .replace('#include <aomap_fragment>', `#include <aomap_fragment>
            // Bounce rises from sunlit water and sand: strong under ledges and towards the river, weak on
            // tops, and swallowed by dark interiors so archways stay deep.
            vec3 bn = inverseTransformDirection(normal, viewMatrix);
            float lit = clamp(0.78 - 0.5 * bn.y + 0.3 * bn.z, 0.25, 1.35) * smoothstep(0.015, 0.16, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)));
            reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * 1.15 + diffuseColor.rgb * uSunBounce * vec3(0.118, 0.106, 0.092) * lit;`);
      }
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', `${airGLSL}\nvoid main() {`)
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = applyAir(gl_FragColor.rgb, (vec4(-vViewPosition, 0.0) * viewMatrix).xyz);');
    };
    m.customProgramCacheKey = () => `${key}|hub`;
  });

  const look = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const goalLook = new THREE.Vector3();
  const lookNow = new THREE.Vector3();
  const drift = new THREE.Vector2();
  const shadowAt = csm.lights.map(() => ({ z: 1e9, x: 0, sun: new THREE.Vector3(), age: 0 }));
  let lift = 1;
  let approach = 0;
  let started = false;
  let active = null;
  let portrait = 0;
  const exposure = new THREE.Vector3(1, 1, 1);
  let lastT = 0;

  // Eye height and lens per chapter: close and low at home, wide in Mumbai, high over the sea.
  const EYE = [2.6, 3.3, 4.3, 3.6, 5.0];
  const LENS = [43, 46, 49, 47, 46];
  const key = (list, pos) => {
    const i = Math.min(Math.floor(pos), list.length - 2);
    return lerp(list[i], list[i + 1], smoothstep(pos - i, 0.1, 0.9));
  };

  // On a tall screen the boat keeps to the far side of the river at Pune, so the fort fits in the picture;
  // at Nanded it leans left for the house.
  const SIDE = [-2.4, 11, 0, 0, 0];

  // Tall screens look a little lower where the sun stands high, so it never hides behind the menu.
  const DIP = [3.4, 3.4, 5.6, 5.6, 3.4];

  // Always looks down-river. Low enough that the banks rise beside you and the water fills the frame.
  function route(t, dt, pointer) {
    const z = -t * LEN + 28;
    const pos = chapterPosition(t);
    const l = lift;
    const y = key(EYE, pos) + l * 17 + portrait * 0.9;
    drift.lerp(pointer, 1 - Math.exp(-dt * 2.4));
    goal.set(riverX(z) + drift.x * 0.7 + key(SIDE, pos) * portrait, y + drift.y * 0.35, z + l * 26 - approach * 6);
    const lz = z - 34;
    goalLook.set(lerp(riverX(lz), riverX(z - 60), 0.35) + drift.x * 2.2, 3.3 + key(EYE, pos) * 0.12 - portrait * key(DIP, pos) + l * 3 + drift.y * 0.8, lz - l * 40);
    goal.y = Math.max(goal.y, heightAt(goal.x, goal.z) + 1.8);
  }

  let lens = 46;
  let shadowLens = 0;
  function setLens() {
    shadowLens = lens;
    camera.fov = lens + portrait * 29;
    camera.updateProjectionMatrix();
    csm.updateFrustums();
  }

  return {
    scene,
    camera,
    sky,
    pipe,
    shared,
    forest,
    landmarks,
    get activeChapter() {
      return active;
    },
    get exposure() {
      return exposure;
    },
    /** 1 = high above the spring, 0 = on the water. */
    set lift(v) {
      lift = v;
    },
    get lift() {
      return lift;
    },
    /** 0..1: walks towards the door as the study opens. */
    set approach(v) {
      approach = v;
    },
    /** After a jump: arrive there at once instead of gliding across the map. */
    snap() {
      started = false;
      lastT = -1;
      boat.settle();
    },
    /** Where the landmark's entrance sits on screen (0..1), for the portal to open from. */
    doorway(ch, out) {
      const s = landmarks.stations.find((x) => x.chapter === ch);
      look.set(s.x, s.y + 4, s.z).project(camera);
      return out.set(clamp(look.x * 0.5 + 0.5, 0.1, 0.9), clamp(look.y * 0.5 + 0.5, 0.25, 0.75));
    },
    resize(w, h, dpr) {
      camera.aspect = w / h;
      portrait = clamp(1.3 - camera.aspect, 0, 0.8);
      setLens();
      shadowAt.forEach((s) => (s.z = 1e9));
      pipe.setSize(Math.round(w * dpr), Math.round(h * dpr));
    },
    update(t, dt, progress, pointer = drift) {
      shared.uTime.value = t;
      const pos = chapterPosition(progress);
      sky.set(pos, scene);
      const i = Math.min(Math.floor(pos), WATERS.length - 2);
      const f = pos - i;
      exposure.fromArray(EXPOSURES[i]).lerp(look.fromArray(EXPOSURES[i + 1]), smoothstep(f, 0.2, 0.85));
      // Between Nanded and Pune the trees close in and the eye opens up, as it would in their shade.
      exposure.multiplyScalar(1 + 0.2 * Math.exp(-(((pos - 0.45) / 0.3) ** 2)));
      const u = water.material.uniforms;
      ['ext', 'scatter'].forEach((k) => {
        const to = k === 'ext' ? u.uExt.value : u.uScatter.value;
        to.set(...WATERS[i][k].map((v, c) => lerp(v, WATERS[i + 1][k][c], f)));
      });
      sky.uniforms.uAir.value.set(lerp(0.00115, 0.00095, smoothstep(pos, 3, 4)) * (1 - lift * 0.45), 90);

      const speed = dt > 0 && lastT >= 0 ? (progress - lastT) / dt : 0;
      lastT = progress;
      const want = key(LENS, pos);
      if (Math.abs(want - lens) > 1e-4) {
        lens = want;
        camera.fov = lens + portrait * 29;
        camera.updateProjectionMatrix();
        if (Math.abs(lens - shadowLens) > 0.5) setLens();
      }
      route(progress, dt, pointer);
      if (!started) {
        camera.position.copy(goal);
        lookNow.copy(goalLook);
        started = true;
      } else {
        const k = 1 - Math.exp(-dt * 4);
        camera.position.lerp(goal, k);
        lookNow.lerp(goalLook, k);
      }
      camera.lookAt(look.copy(lookNow));
      // Banks a touch into each bend, like standing in a boat.
      camera.rotateZ(clamp((riverX(camera.position.z - 14) - riverX(camera.position.z)) * -0.0028, -0.035, 0.035));
      camera.updateMatrixWorld();

      const sun = shared.uSunDir.value;
      csm.lightDirection.copy(sun).negate();
      // Near shadows follow every step; the wide ones are only redrawn after the camera has moved.
      const keep = csm.lights.map((l) => [l.position.clone(), l.target.position.clone()]);
      csm.update();
      // At most one map per frame once running, so shadows never cause a hitch.
      let drawn = false;
      // Whichever map is most out of date for its size goes first.
      const stale = (k) => Math.hypot(camera.position.x - shadowAt[k].x, camera.position.z - shadowAt[k].z) / [0.4, 2.5, 6][k];
      const order = csm.lights.map((_, k) => k).sort((a, b) => stale(b) - stale(a));
      order.forEach((k) => {
        const l = csm.lights[k];
        const s = shadowAt[k];
        l.color.copy(shared.uSunColor.value);
        const moved = Math.hypot(camera.position.x - s.x, camera.position.z - s.z);
        s.age++;
        const wants = moved > [0.4, 2.5, 6][k] || s.sun.dot(sun) < 0.99998 || (k === 0 && s.age > 5);
        const due = wants && (!drawn || moved > 40);
        drawn ||= due;
        if (due) {
          s.x = camera.position.x;
          s.z = camera.position.z;
          s.sun.copy(sun);
          s.age = 0;
          l.shadow.needsUpdate = true;
        } else {
          l.position.copy(keep[k][0]);
          l.target.position.copy(keep[k][1]);
        }
        l.updateMatrixWorld();
        l.target.updateMatrixWorld();
      });

      terrain.userData.update(camera.position);
      grass.userData.update(camera.position.x, camera.position.z);
      forest.userData.update(camera.position.x, camera.position.z);
      boat.update(t, dt, camera.position.z, speed, portrait, progress, lift);
      boat.mesh.visible = true;
      birds.update(camera);
      water.userData.update(camera);
      const z = -progress * LEN;
      // A chapter begins a little before the place its button takes you to.
      active = landmarks.stations.find((s) => progress > stopFor(s.chapter) - 0.016 && (z > s.z - 12 || s.chapter.id === 'ocean'))?.chapter ?? null;
      water.material.uniforms.uWake.value = boat.trail;
      landmarks.group.children.forEach((g) => (g.visible = g.position.z < camera.position.z + 60));
      coast.visible = camera.position.z < -300;
      return active;
    },
    /** Fewer blades of grass, for devices that struggle with geometry rather than pixels. */
    thinGrass(k) {
      grass.userData.thin(k);
    },
    /** Builds every shader ahead of the first frame, for the same targets that will be drawn to. */
    async compile() {
      renderer.setRenderTarget(pipe.land);
      const a = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(pipe.frame);
      const b = renderer.compileAsync(waterScene, camera);
      renderer.setRenderTarget(null);
      await Promise.all([a, b]);
    },
    render() {
      return pipe.render(scene, waterScene);
    },
  };
}
