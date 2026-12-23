import * as THREE from 'three';

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const e = new THREE.Euler();

/** Placement matrix for one item: { x, y, z, scale, tall, yaw, tilt, roll }. */
export function compose(it, out) {
  q.setFromEuler(e.set(it.tilt ?? 0, it.yaw, it.roll ?? 0));
  return out.compose(p.set(it.x, it.y, it.z), q, s.set(it.scale, it.scale * (it.tall ?? 1), it.scale));
}

/**
 * A pool of instances refilled from a long, z-sorted list with whatever is currently in range.
 * Thousands of things can stand along the river while only those near the camera cost anything.
 */
export function createPool(parts, items, { near = 0, range, capacity }) {
  items.sort((a, b) => b.z - a.z);
  items.forEach((it) => (it.matrix ??= compose(it, m4).toArray(new Float32Array(16))));
  const n = Math.min(items.length, capacity);
  const matrix = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(n, 1) * 16), 16);
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(n, 1) * 3), 3);
  matrix.setUsage(THREE.DynamicDrawUsage);
  tint.setUsage(THREE.DynamicDrawUsage);
  const meshes = parts.map(({ geometry, material, shadowOnly, layer, tinted }) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(n, 1));
    mesh.instanceMatrix = matrix;
    if (tinted) mesh.instanceColor = tint;
    mesh.frustumCulled = false;
    mesh.receiveShadow = !shadowOnly;
    mesh.castShadow = !!shadowOnly;
    if (shadowOnly) mesh.layers.set(layer);
    mesh.count = 0;
    return mesh;
  });
  return {
    meshes,
    update(x, z) {
      let c = 0;
      for (const it of items) {
        if (it.z > z + 26) continue;
        if (it.z < z - range || c >= n) break;
        const d = Math.hypot(it.x - x, it.z - z);
        if (d > range || d < near) continue;
        matrix.array.set(it.matrix, c * 16);
        tint.array[c * 3] = it.tint[0];
        tint.array[c * 3 + 1] = it.tint[1];
        tint.array[c * 3 + 2] = it.tint[2];
        c++;
      }
      matrix.needsUpdate = tint.needsUpdate = true;
      for (const m of meshes) {
        m.count = c;
        m.visible = c > 0;
      }
    },
  };
}
