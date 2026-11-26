import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createStage } from '../lib/stage.js';

function pebbleGeometry() {
  let g = new THREE.IcosahedronGeometry(1, 40);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const d = 1 + 0.06 * Math.sin(v.x * 3.1 + v.y * 2.3) + 0.04 * Math.sin(v.z * 5.0 + v.x * 1.7);
    v.multiplyScalar(1.25 * d);
    v.y *= 0.7;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function initGlass(canvas) {
  const stage = createStage(canvas);
  const { renderer } = stage;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0d11);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 7);

  const palette = [0xc9a46a, 0x2c5a63, 0xe9e4d8, 0x8fb7bd, 0xd9774b];
  const ribbons = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.12 + Math.random() * 0.45, 9),
      new THREE.MeshBasicMaterial({ color: palette[i % palette.length], toneMapped: false }),
    );
    mesh.position.set((i - 8) * 0.6, 0, -2.4 - Math.random() * 1.2);
    mesh.rotation.z = 0.38;
    mesh.userData.speed = 0.15 + Math.random() * 0.35;
    ribbons.add(mesh);
  }
  scene.add(ribbons);

  const pebble = new THREE.Mesh(
    pebbleGeometry(),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transmission: 1,
      thickness: 1.6,
      roughness: 0.04,
      ior: 1.45,
      dispersion: 4,
      iridescence: 0.45,
      iridescenceIOR: 1.3,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      attenuationColor: new THREE.Color(0xbfe3e6),
      attenuationDistance: 3,
    }),
  );
  scene.add(pebble);

  const key = new THREE.DirectionalLight(0xffffff, 2);
  key.position.set(3, 4, 5);
  scene.add(key);

  const ptr = new THREE.Vector2();
  let last = 0;

  stage.onResize = (w, h) => {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  stage.onFrame = (t) => {
    const dt = Math.min(t - last, 0.05);
    last = t;
    ptr.lerp(stage.pointer, 0.05);
    for (const r of ribbons.children) {
      r.position.x += r.userData.speed * dt;
      if (r.position.x > 5.5) r.position.x -= 11;
    }
    pebble.rotation.set(ptr.y * 0.6 + Math.sin(t * 0.3) * 0.2, t * 0.25 + ptr.x * 0.9, Math.sin(t * 0.2) * 0.15);
    pebble.position.y = Math.sin(t * 0.7) * 0.08;
    renderer.render(scene, camera);
  };
  stage.resize();
}
