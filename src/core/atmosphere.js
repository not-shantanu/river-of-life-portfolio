import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { AerialPerspectiveEffect, PrecomputedTexturesGenerator, SkyMaterial, getSunLightColor } from '@takram/three-atmosphere';
import { CloudsEffect, CLOUD_SHAPE_TEXTURE_SIZE, CLOUD_SHAPE_DETAIL_TEXTURE_SIZE } from '@takram/three-clouds';
import { Ellipsoid, Geodetic, radians, DataTextureLoader, parseUint8Array, STBNLoader } from '@takram/three-geospatial';

// The world origin sits on the Deccan near Nanded at sea level, so the ocean chapter is true sea level.
const ORIGIN = new Geodetic(radians(77.32), radians(19.15), 0).toECEF();
const ASSETS = '/atmos';

function worldToECEF() {
  const east = new THREE.Vector3();
  const north = new THREE.Vector3();
  const up = new THREE.Vector3();
  Ellipsoid.WGS84.getEastNorthUpVectors(ORIGIN, east, north, up);
  // World +X = east, +Y = up, +Z = south, so the river runs north as -Z.
  return new THREE.Matrix4().makeBasis(east, up, north.negate()).setPosition(ORIGIN);
}

function loadTexture(url) {
  return new THREE.TextureLoader().load(url, (t) => {
    t.minFilter = THREE.LinearMipMapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.needsUpdate = true;
  });
}

function load3D(url, size) {
  return new DataTextureLoader(THREE.Data3DTexture, parseUint8Array, {
    width: size,
    height: size,
    depth: size,
    format: THREE.RedFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    wrapR: THREE.RepeatWrapping,
    colorSpace: THREE.NoColorSpace,
  }).load(url);
}

/**
 * River render chain: scene → ambient occlusion → volumetric clouds + physical sky and aerial
 * perspective → bloom, all in linear HDR. Tone mapping and grading stay in the compositor.
 * Also keeps an image-based light rendered from the same sky so every surface is lit by it.
 */
export function createAtmospherePipe(renderer, scene, camera) {
  const toECEF = worldToECEF();
  const sunECEF = new THREE.Vector3(0, 1, 0);
  const sunWorld = new THREE.Vector3(0, 1, 0);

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

  const aerial = new AerialPerspectiveEffect(camera, { sky: true, sun: true, moon: false });
  aerial.worldToECEFMatrix.copy(toECEF);

  const clouds = new CloudsEffect(camera);
  clouds.worldToECEFMatrix.copy(toECEF);
  clouds.qualityPreset = 'medium';
  clouds.coverage = 0.34;
  clouds.localWeatherVelocity.set(0.0012, 0.0003);
  clouds.localWeatherTexture = loadTexture(`${ASSETS}/local_weather.png`);
  clouds.turbulenceTexture = loadTexture(`${ASSETS}/turbulence.png`);
  clouds.shapeTexture = load3D(`${ASSETS}/shape.bin`, CLOUD_SHAPE_TEXTURE_SIZE);
  clouds.shapeDetailTexture = load3D(`${ASSETS}/shape_detail.bin`, CLOUD_SHAPE_DETAIL_TEXTURE_SIZE);
  const stbn = new STBNLoader().load(`${ASSETS}/stbn.bin`);
  clouds.stbnTexture = stbn;
  aerial.stbnTexture = stbn;
  const linkClouds = () => {
    aerial.overlay = clouds.atmosphereOverlay;
    aerial.shadow = clouds.atmosphereShadow;
    aerial.shadowLength = clouds.atmosphereShadowLength;
  };
  clouds.events.addEventListener('change', linkClouds);
  linkClouds();

  composer.addPass(new EffectPass(camera, clouds, aerial));

  const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.32, luminanceSmoothing: 0.25, intensity: 0.55, radius: 0.72 });
  composer.addPass(new EffectPass(camera, bloom));

  /* ---------- Sky-lit environment ---------- */

  const skyMaterial = new SkyMaterial({ ground: true, groundAlbedo: new THREE.Color(0.16, 0.17, 0.11) });
  skyMaterial.worldToECEFMatrix.copy(toECEF);
  const skyScene = new THREE.Scene();
  const skyQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMaterial);
  skyQuad.frustumCulled = false;
  skyScene.add(skyQuad);
  const cubeTarget = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
  const cubeCamera = new THREE.CubeCamera(0.1, 10, cubeTarget);
  // Sampling the sky from exactly sea level puts rays on the ground sphere and yields NaN.
  cubeCamera.position.y = 100;
  skyScene.add(cubeCamera);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envTarget = null;
  const envSun = new THREE.Vector3(0, -1, 0);

  const textures = { ready: false };
  const generator = new PrecomputedTexturesGenerator(renderer, { higherOrderScattering: true });
  const ready = generator.update().then(() => {
    Object.assign(aerial, generator.textures);
    Object.assign(clouds, generator.textures);
    Object.assign(skyMaterial, generator.textures);
    textures.ready = true;
    textures.transmittance = generator.textures.transmittanceTexture;
  });

  function refreshEnvironment(force) {
    if (!textures.ready || (!force && envSun.dot(sunECEF) > 0.99995)) return;
    envSun.copy(sunECEF);
    skyMaterial.sunDirection.copy(sunECEF);
    cubeCamera.update(renderer, skyScene);
    const next = pmrem.fromCubemap(cubeTarget.texture, envTarget ?? undefined);
    envTarget = next;
    scene.environment = next.texture;
  }

  const cameraECEF = new THREE.Vector3();
  const swaps = () => composer.passes.filter((p) => p.enabled && p.needsSwap).length;

  return {
    ready,
    composer,
    clouds,
    aerial,
    ao,
    bloom,
    sunWorld,
    /** Unfiltered sky radiance cube, for mirror-like reflections (sea). */
    skyCube: cubeTarget.texture,
    /** Direction towards the sun in world space; updates sky, clouds and the image-based light. */
    setSun(dir) {
      sunWorld.copy(dir).normalize();
      sunECEF.copy(sunWorld).transformDirection(toECEF);
      aerial.sunDirection.copy(sunECEF);
      clouds.sunDirection.copy(sunECEF);
    },
    /** Sunlight reaching the camera through the atmosphere, in the same units as the sky. */
    sunColor(out) {
      if (!textures.ready) return out.setRGB(1.6, 1.5, 1.35);
      cameraECEF.copy(camera.position).applyMatrix4(toECEF);
      return getSunLightColor(textures.transmittance, cameraECEF, sunECEF, out);
    },
    update() {
      refreshEnvironment(false);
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
