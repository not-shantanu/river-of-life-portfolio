import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { SKY } from './skyBaked.js';

// The sky was rendered once from a physical atmosphere with volumetric clouds and saved as images:
// public/sky/sky.webp holds six 90° views (3 x 2), light.bin the cloudless cube that lights the scene.
const ENV_SIZE = 64;

const skyFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uMax;
  uniform float uTime;
  varying vec3 vDir;

  void main() {
    vec3 d = normalize(vDir);
    // Clouds drift a few degrees back and forth; below the horizon the haze line carries on.
    float a = sin(uTime * 0.012) * 0.07;
    d.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * d.xz;
    d.y = max(d.y, 0.002);
    vec3 n = abs(d);
    vec3 f, r, u;
    vec2 cell;
    if (n.y > n.x && n.y > n.z) {
      f = vec3(0.0, 1.0, 0.0); r = vec3(1.0, 0.0, 0.0); u = vec3(0.0, 0.0, 1.0); cell = vec2(1.0, 0.0);
    } else if (n.x > n.z) {
      f = vec3(sign(d.x), 0.0, 0.0); r = vec3(0.0, 0.0, sign(d.x)); u = vec3(0.0, 1.0, 0.0); cell = vec2(d.x > 0.0 ? 1.0 : 2.0, 1.0);
    } else {
      f = vec3(0.0, 0.0, sign(d.z)); r = vec3(-sign(d.z), 0.0, 0.0); u = vec3(0.0, 1.0, 0.0); cell = vec2(0.0, d.z < 0.0 ? 1.0 : 0.0);
    }
    vec2 st = clamp(vec2(dot(d, r), dot(d, u)) / dot(d, f) * 0.5 + 0.5, 0.0005, 0.9995);
    vec3 c = texture2D(uMap, (cell + st) / vec2(3.0, 2.0)).rgb;
    gl_FragColor = vec4(pow(c, vec3(2.2)) * uMax, 1.0);
  }
`;

function createSkyDome() {
  const uniforms = { uMap: { value: null }, uMax: { value: SKY.max }, uTime: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        // Rotation only, pinned to the far plane.
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
      }
    `,
    fragmentShader: skyFragment,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1000; // after the solid world, so only uncovered pixels are shaded
  return { mesh, uniforms };
}

/**
 * River render chain: scene (with the painted sky) → ambient occlusion → bloom, in linear HDR.
 * Tone mapping and grading stay in the compositor.
 */
export function createAtmospherePipe(renderer, scene, camera) {
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
  composer.autoRenderToScreen = false;
  composer.addPass(new RenderPass(scene, camera));

  const ao = new N8AOPostPass(scene, camera, 1, 1);
  ao.setQualityMode('Medium');
  Object.assign(ao.configuration, {
    aoRadius: 3.0,
    distanceFalloff: 1.2,
    intensity: 2.4,
    halfRes: true,
    gammaCorrection: false,
  });
  composer.addPass(ao);

  // Dreamy glow: a low threshold and wide radius let the whole sunlit land bleed softly into the haze.
  const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.035, luminanceSmoothing: 0.25, intensity: 1.1, radius: 0.86 });
  composer.addPass(new EffectPass(camera, bloom));

  const sky = createSkyDome();
  scene.add(sky.mesh);

  /* ---------- Sky-lit environment ---------- */

  const faces = Array.from({ length: 6 }, () => {
    const face = new THREE.DataTexture(new Uint16Array(ENV_SIZE * ENV_SIZE * 4), ENV_SIZE, ENV_SIZE);
    face.type = THREE.HalfFloatType;
    return face;
  });
  const skyCube = new THREE.CubeTexture(faces);
  Object.assign(skyCube, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });

  function lightScene() {
    const probe = new THREE.Scene();
    probe.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(10, 10, 10),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          uniforms: { uCube: { value: skyCube } },
          vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: 'uniform samplerCube uCube; varying vec3 vDir; void main() { gl_FragColor = textureCube(uCube, vDir); }',
        }),
      ),
    );
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(probe).texture;
    pmrem.dispose();
  }

  const ready = Promise.all([
    new THREE.TextureLoader().loadAsync('/sky/sky.webp'),
    fetch('/sky/light.bin').then((r) => r.arrayBuffer()),
  ]).then(([map, buffer]) => {
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    sky.uniforms.uMap.value = map;
    const data = new Uint16Array(buffer);
    faces.forEach((face, i) => face.image.data.set(data.subarray(i * face.image.data.length, (i + 1) * face.image.data.length)));
    skyCube.needsUpdate = true;
    lightScene();
  });

  // The effects keep their own full-screen passes; find them so their shaders can be built off the main thread.
  function fullscreenPasses() {
    const found = [];
    const seen = new Set();
    const walk = (o, depth) => {
      if (!o || typeof o !== 'object' || depth > 3 || seen.has(o) || ArrayBuffer.isView(o)) return;
      seen.add(o);
      if (o.scene?.isScene && o.camera && o.fullscreenMaterial) found.push(o);
      for (const v of Object.values(o)) walk(v, depth + 1);
    };
    composer.passes.forEach((p) => walk(p, 0));
    return found;
  }

  const swaps = () => composer.passes.filter((p) => p.enabled && p.needsSwap).length;

  return {
    ready,
    composer,
    ao,
    bloom,
    /** Unfiltered sky radiance cube, for mirror-like reflections (sea). */
    skyCube,
    /** The linear HDR buffer the scene is drawn into. */
    get target() {
      return composer.inputBuffer;
    },
    compilePasses() {
      renderer.setRenderTarget(composer.inputBuffer);
      const done = fullscreenPasses().map((p) => renderer.compileAsync(p.scene, p.camera));
      renderer.setRenderTarget(null);
      return Promise.all(done);
    },
    update(t) {
      sky.uniforms.uTime.value = t;
    },
    setSize(w, h) {
      composer.setSize(w, h, false);
    },
    render() {
      composer.render();
      return (swaps() % 2 ? composer.outputBuffer : composer.inputBuffer).texture;
    },
  };
}
