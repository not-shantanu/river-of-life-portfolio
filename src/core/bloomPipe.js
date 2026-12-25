import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/** The study's own small chain: antialiased HDR render, then a restrained bloom. The compositor grades it. */
export function createBloomPipe(renderer, quality) {
  const size = new THREE.Vector2();
  renderer.getSize(size);

  const hdr = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), {
    type: THREE.HalfFloatType,
    samples: quality.name === 'low' ? 0 : quality.small ? 2 : 4,
  });

  const composer = new EffectComposer(renderer, hdr);
  composer.renderToScreen = false;

  const renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
  composer.addPass(renderPass);

  const bloom = new UnrealBloomPass(size.clone(), 0.05, 0.3, 1.7);
  composer.addPass(bloom);

  return {
    bloom,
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
