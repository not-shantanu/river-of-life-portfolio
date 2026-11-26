import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const FACES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

// Grows branching ice needles inward from the walls of a box, leaving a clear cavity
// in the middle for the frozen object. Returns instance matrices for an elongated octahedron.
export function growCrystals(half, random, { max = 170, seeds = 16, cavity = 0.55 } = {}) {
  const inner = half.clone().multiplyScalar(0.9);
  const inside = (p) => Math.abs(p.x) < inner.x && Math.abs(p.y) < inner.y && Math.abs(p.z) < inner.z;
  const randomUnit = () => new THREE.Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1).normalize();

  const queue = [];
  for (let i = 0; i < seeds; i++) {
    const [fx, fy, fz] = FACES[Math.floor(random() * FACES.length)];
    const normal = new THREE.Vector3(fx, fy, fz);
    const p = new THREE.Vector3((random() * 2 - 1) * inner.x, (random() * 2 - 1) * inner.y, (random() * 2 - 1) * inner.z);
    if (fx) p.x = fx * inner.x;
    if (fy) p.y = fy * inner.y;
    if (fz) p.z = fz * inner.z;
    const dir = normal.clone().negate().addScaledVector(randomUnit(), 0.7).normalize();
    queue.push({ p, dir, len: 0.35 + random() * 0.45, depth: 0 });
  }

  const matrices = [];
  const dummy = new THREE.Object3D();
  const end = new THREE.Vector3();
  const mid = new THREE.Vector3();

  while (queue.length && matrices.length < max) {
    const s = queue.shift();
    let len = s.len;
    end.copy(s.p).addScaledVector(s.dir, len);
    while ((!inside(end) || end.length() < cavity) && len > 0.06) {
      len *= 0.7;
      end.copy(s.p).addScaledVector(s.dir, len);
    }
    if (len <= 0.06) continue;

    mid.copy(s.p).lerp(end, 0.5);
    const thick = Math.max(0.012, (0.04 - s.depth * 0.008) * (0.6 + random() * 0.8));
    dummy.position.copy(mid);
    dummy.quaternion.setFromUnitVectors(UP, s.dir);
    dummy.scale.set(thick, len * 0.5, thick);
    dummy.updateMatrix();
    matrices.push(dummy.matrix.clone());

    if (s.depth < 3) {
      const kids = 2 + Math.floor(random() * 2);
      for (let k = 0; k < kids; k++) {
        const origin = s.p.clone().addScaledVector(s.dir, len * (0.3 + random() * 0.6));
        const dir = s.dir.clone().addScaledVector(randomUnit(), 0.9).normalize();
        queue.push({ p: origin, dir, len: len * (0.55 + random() * 0.25), depth: s.depth + 1 });
      }
    }
  }
  return matrices;
}
