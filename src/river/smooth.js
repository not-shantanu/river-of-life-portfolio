import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Shared high-res geometry helpers — smooth + sharp, not boxy. */

export function cast(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function smoothBox(w, h, d, material, { radius = 0.1, segments = 8 } = {}) {
  const r = Math.min(radius, Math.min(w, h, d) * 0.22);
  return cast(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, segments, r), material));
}

export function smoothCyl(rt, rb, h, material, segments = 64) {
  return cast(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segments, 2, false), material));
}

export function smoothSphere(r, material, { width = 64, height = 40, phiStart = 0, phiLength = Math.PI * 2, thetaStart = 0, thetaLength = Math.PI } = {}) {
  return cast(new THREE.Mesh(new THREE.SphereGeometry(r, width, height, phiStart, phiLength, thetaStart, thetaLength), material));
}

export function smoothCone(r, h, material, segments = 40) {
  return cast(new THREE.Mesh(new THREE.ConeGeometry(r, h, segments), material));
}

export function smoothTorus(r, tube, material, { radial = 16, tubular = 64, arc = Math.PI * 2 } = {}) {
  return cast(new THREE.Mesh(new THREE.TorusGeometry(r, tube, radial, tubular, arc), material));
}

/** Dome from lathe profile — buttery smooth. */
export function smoothDome(radius, material, { segments = 64 } = {}) {
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const a = t * Math.PI * 0.5;
    pts.push(new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius));
  }
  return cast(new THREE.Mesh(new THREE.LatheGeometry(pts, segments), material));
}
