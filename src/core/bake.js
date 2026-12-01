import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ATTRS = ['position', 'normal', 'uv'];

function materialKey(m) {
  const hex = (c) => (c ? c.getHexString() : '-');
  return [
    m.type,
    hex(m.color),
    hex(m.emissive),
    m.emissiveIntensity ?? 0,
    m.roughness ?? 0,
    m.metalness ?? 0,
    m.envMapIntensity ?? 1,
    m.map?.uuid ?? '-',
    m.roughnessMap?.uuid ?? '-',
    m.normalMap?.uuid ?? '-',
    m.side,
    m.transparent,
    m.opacity,
  ].join('|');
}

function normalise(geometry) {
  const g = geometry.index ? geometry.clone() : geometry.clone().setIndex([...Array(geometry.attributes.position.count).keys()]);
  for (const name of Object.keys(g.attributes)) if (!ATTRS.includes(name)) g.deleteAttribute(name);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.morphAttributes = {};
  return g;
}

/**
 * Collapses every static mesh under `root` into one mesh per distinct material and drops
 * point lights. Emissive materials still feed bloom, so lamps keep their glow.
 */
export function bakeStatic(root) {
  root.updateMatrixWorld(true);
  const toLocal = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const m = new THREE.Matrix4();
  const buckets = new Map();

  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
    const key = materialKey(o.material);
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { material: o.material, geometries: [], cast: false, receive: false }));
    m.multiplyMatrices(toLocal, o.matrixWorld);
    b.geometries.push(normalise(o.geometry).applyMatrix4(m));
    b.cast ||= o.castShadow;
    b.receive ||= o.receiveShadow;
  });

  const out = new THREE.Group();
  out.position.copy(root.position);
  out.quaternion.copy(root.quaternion);
  out.scale.copy(root.scale);
  for (const b of buckets.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(b.geometries, false), b.material);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    out.add(mesh);
    b.geometries.forEach((g) => g.dispose());
  }
  return out;
}
