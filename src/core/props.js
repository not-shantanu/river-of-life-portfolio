import * as THREE from 'three';
import { notebookTexture } from './textures.js';

export function paperBoatGeometry() {
  const B1 = [-0.5, 0, 0];
  const B2 = [0.5, 0, 0];
  const T1 = [-1, 0.42, 0];
  const T2 = [1, 0.42, 0];
  const MA = [0, 0.42, 0.32];
  const MB = [0, 0.42, -0.32];
  const SL = [-0.5, 0.42, 0];
  const SR = [0.5, 0.42, 0];
  const S = [0, 1.02, 0];
  const tris = [B1, B2, MA, B1, MA, T1, B2, T2, MA, B2, B1, MB, B1, T1, MB, B2, MB, T2, SL, SR, S];
  const position = new Float32Array(tris.flat());
  const uv = new Float32Array(tris.flatMap(([x, y]) => [(x + 1) / 2, y]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.translate(0, -0.45, 0);
  g.computeVertexNormals();
  return g;
}

export function makeBoat() {
  return new THREE.Mesh(
    paperBoatGeometry(),
    new THREE.MeshStandardMaterial({ map: notebookTexture(), side: THREE.DoubleSide, roughness: 0.85 }),
  );
}

const brass = () => new THREE.MeshStandardMaterial({ color: '#c9a45c', metalness: 1, roughness: 0.3 });

export function makeKey() {
  const m = brass();
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.065, 20, 56), m);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.95, 20), m);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = 0.69;
  g.add(ring, shaft);
  [
    [0.92, 0.17],
    [1.04, 0.12],
    [1.12, 0.2],
  ].forEach(([x, h]) => {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.05), m);
    tooth.position.set(x, -h / 2, 0);
    g.add(tooth);
  });
  g.children.forEach((c) => (c.position.x -= 0.45));
  g.rotation.set(0.3, -0.5, 0.35);
  return g;
}

export function makePencil() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 1.3, 6),
    new THREE.MeshStandardMaterial({ color: '#e0a63a', roughness: 0.45, flatShading: true }),
  );
  const wood = new THREE.Mesh(
    new THREE.ConeGeometry(0.075, 0.24, 6),
    new THREE.MeshStandardMaterial({ color: '#e9c79c', roughness: 0.8, flatShading: true }),
  );
  wood.rotation.x = Math.PI;
  wood.position.y = -0.77;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.075, 16), new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.4 }));
  tip.rotation.x = Math.PI;
  tip.position.y = -0.875;
  const ferrule = new THREE.Mesh(
    new THREE.CylinderGeometry(0.078, 0.078, 0.13, 24),
    new THREE.MeshStandardMaterial({ color: '#bdbdbd', metalness: 1, roughness: 0.25 }),
  );
  ferrule.position.y = 0.715;
  const eraser = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.072, 0.12, 24),
    new THREE.MeshStandardMaterial({ color: '#d98579', roughness: 0.9 }),
  );
  eraser.position.y = 0.84;
  g.add(body, wood, tip, ferrule, eraser);
  g.rotation.set(0.2, 0.4, 0.55);
  return g;
}

export function makeCompass() {
  const g = new THREE.Group();
  const m = brass();
  const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.13, 64), m);
  const face = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 0.135, 64),
    new THREE.MeshStandardMaterial({ color: '#efe8da', roughness: 0.7 }),
  );
  const north = new THREE.Mesh(
    new THREE.ConeGeometry(0.05, 0.3, 4),
    new THREE.MeshStandardMaterial({ color: '#c8473b', roughness: 0.5 }),
  );
  north.rotation.x = Math.PI / 2;
  north.position.set(0, 0.08, 0.15);
  const south = new THREE.Mesh(
    new THREE.ConeGeometry(0.05, 0.3, 4),
    new THREE.MeshStandardMaterial({ color: '#3b4148', roughness: 0.5 }),
  );
  south.rotation.x = -Math.PI / 2;
  south.position.set(0, 0.08, -0.15);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 16), m);
  pin.position.y = 0.09;
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 12, 32), m);
  loop.position.set(0, 0, 0.48);
  loop.rotation.y = Math.PI / 2;
  const needle = new THREE.Group();
  needle.add(north, south);
  g.add(casing, face, needle, pin, loop);
  g.userData.needle = needle;
  g.rotation.set(1.15, 0, 0.25);
  return g;
}
