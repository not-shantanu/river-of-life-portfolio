import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * Awwwards-3D post chain (skill): HDR buffer → RenderPass → UnrealBloom.
 * Tone map / grain stay in our compositor so world transitions still work.
 */
export function createBloomPipe(renderer) {
  const size = new THREE.Vector2();
  renderer.getSize(size);

  const hdr = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), {
    type: THREE.HalfFloatType,
    samples: 0,
  });

  const composer = new EffectComposer(renderer, hdr);
  composer.renderToScreen = false;

  const renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
  composer.addPass(renderPass);

  const bloom = new UnrealBloomPass(size.clone(), 0.12, 0.22, 0.94);
  composer.addPass(bloom);

  return {
    bloom,
    get target() {
      return composer.readBuffer;
    },
    setSize(w, h, dpr = 1) {
      const pw = Math.max(1, Math.round(w * dpr));
      const ph = Math.max(1, Math.round(h * dpr));
      composer.setSize(pw, ph);
      composer.setPixelRatio(1);
      bloom.resolution.set(pw, ph);
    },
    render(scene, camera) {
      renderPass.scene = scene;
      renderPass.camera = camera;
      composer.render();
      return composer.readBuffer.texture;
    },
  };
}
