import * as THREE from 'three';
import { riverX, halfWidth } from './land.js';

/** A paper boat folded from a ruled notebook page. It drifts ahead of the visitor all the way down. */
function pageTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#f3eee0';
  x.fillRect(0, 0, 512, 512);
  x.strokeStyle = 'rgba(70,110,160,.34)';
  x.lineWidth = 2;
  for (let y = 30; y < 512; y += 27) {
    x.beginPath();
    x.moveTo(0, y);
    x.lineTo(512, y);
    x.stroke();
  }
  x.strokeStyle = 'rgba(196,70,60,.5)';
  x.beginPath();
  x.moveTo(70, 0);
  x.lineTo(70, 512);
  x.stroke();
  // Folds: a soft shadow on one side of each crease, a worn bright edge on the other.
  for (const [ax, ay, bx, by] of [[256, 0, 256, 512], [0, 512, 256, 260], [512, 512, 256, 260], [0, 300, 512, 300], [128, 512, 256, 0], [384, 512, 256, 0]]) {
    const n = Math.hypot(bx - ax, by - ay);
    const ox = ((by - ay) / n) * 5;
    const oy = (-(bx - ax) / n) * 5;
    for (const [k, w, col] of [[1, 13, 'rgba(96,78,58,.2)'], [0, 4, 'rgba(84,66,48,.5)'], [-0.8, 4, 'rgba(255,255,250,.85)']]) {
      x.strokeStyle = col;
      x.lineWidth = w;
      x.beginPath();
      x.moveTo(ax + ox * k, ay + oy * k);
      x.lineTo(bx + ox * k, by + oy * k);
      x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function geometry() {
  const B1 = [-0.5, 0, 0], B2 = [0.5, 0, 0], T1 = [-1, 0.42, 0], T2 = [1, 0.42, 0];
  const MA = [0, 0.4, 0.34], MB = [0, 0.4, -0.34], SL = [-0.5, 0.36, 0], SR = [0.5, 0.36, 0], S = [0, 1.0, 0], C = [0, 0.3, 0.05], D = [0, 0.3, -0.05];
  const tris = [B1, B2, MA, B1, MA, T1, B2, T2, MA, B2, B1, MB, B1, T1, MB, B2, MB, T2, SL, C, S, C, SR, S, SR, D, S, D, SL, S];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(tris.flatMap(([x, y, z]) => [(x + 1) / 2 + z * 0.3, y]), 2));
  g.computeVertexNormals();
  g.rotateY(Math.PI / 2);
  return g;
}

export function createBoat(shared) {
  const mesh = new THREE.Mesh(geometry(), new THREE.MeshStandardMaterial({ map: pageTexture(), side: THREE.DoubleSide, roughness: 0.9 }));
  mesh.castShadow = mesh.receiveShadow = true;
  // Paper lets light through, so the shaded side never goes grey.
  mesh.material.onBeforeCompile = (s) => {
    s.uniforms.uSunColor = shared.uSunColor;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSunColor;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uSunColor * (0.13 + 0.07 * smoothstep(0.1, 0.9, vMapUv.y));');
  };
  mesh.scale.setScalar(1);
  let sway = 0;
  let pace = 0;
  let way = 0;
  let lag = 0;
  let back = 1;
  let z = 0;
  return {
    mesh,
    /** How strongly it parts the water, 0..1. */
    trail: 0.2,
    settle() {
      way = lag = sway = pace = 0;
    },
    wake: new THREE.Vector4(0, 0, 0, -1),
    update(t, dt, camZ, speed, portrait = 0, progress = 0, lift = 0) {
      // A wheel notch is a jolt; a boat answers it slowly.
      pace += (Math.abs(speed) - pace) * (1 - Math.exp(-dt * 2.2));
      way += (speed - way) * (1 - Math.exp(-dt * 1.4));
      // It hangs back when you set off and runs on a little when you stop.
      lag += (Math.max(-3, Math.min(3, (speed - way) * 90)) - lag) * (1 - Math.exp(-dt * 3));
      const sea = Math.max(0, Math.min(1, (progress - 0.86) / 0.08));
      z = camZ - 14 - lift * 34 - portrait * 6.5 - sea * (5 + portrait * 16) + lag - Math.sin(t * 0.23) * 0.5;
      const under = Math.min(Math.abs(way) * 30, 1);
      this.trail = 0.34 + 0.66 * under;
      // Going back upstream it simply drifts astern: the wake dies away, then forms on the other side.
      back += (Math.max(-1, Math.min(1, 1 - Math.max(0, -way) * 260)) - back) * (1 - Math.exp(-dt * 2.5));
      this.trail *= Math.min(1, Math.abs(back) * 1.4);
      const w = Math.min(halfWidth(z) * 0.28, 2.4);
      const x = riverX(z) + (Math.sin(t * 0.31) * w * 0.4 + w * 0.12) * (1 - portrait) - Math.exp(-(((progress - 0.05) / 0.05) ** 2)) * w * 0.75 + Math.exp(-(((progress - 0.654) / 0.05) ** 2)) * w * 0.45 * (1 - portrait);
      const heading = Math.atan2(riverX(z - 3) - riverX(z + 3), -6);
      sway += (Math.min(pace * 8, 0.25) - sway) * Math.min(1, dt * 2);
      mesh.position.set(x, -0.05 + Math.sin(t * 1.3) * 0.025, z);
      mesh.rotation.set(Math.sin(t * 1.1) * 0.05 - sway * 0.2, heading + Math.PI + 0.62 - under * 0.42 + Math.sin(t * 0.4) * (0.2 - under * 0.12), Math.sin(t * 0.9 + 1) * 0.07);
      const turned = back < 0 ? -1 : 1;
      this.wake.set(x, z, Math.sin(heading) * turned, Math.cos(heading) * turned);
    },
  };
}
