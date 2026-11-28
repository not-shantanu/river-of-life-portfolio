import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

/** Outdoor HDRI (Polyhaven CC0) — Awwwards skill: env map > more polygons. */
const HDRI_URL = 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/qwantani_noon_1k.hdr';

export function loadOutdoorHDRI() {
  return new Promise((resolve) => {
    new RGBELoader().load(
      HDRI_URL,
      (tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        resolve(tex);
      },
      undefined,
      () => resolve(null),
    );
  });
}
