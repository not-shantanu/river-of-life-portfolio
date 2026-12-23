import * as THREE from 'three';
import { CHAPTERS } from './story.js';
import { riverX, halfWidth, heightAt, LEN } from './land.js';
import { cityFor } from './cities.js';
import { bakeStatic } from '../core/bake.js';

// How far a city must slide away from the river so nothing above the waterline stands in the channel.
function intrusion(city, side, margin = 1) {
  const v = new THREE.Vector3();
  let need = 0;
  city.updateMatrixWorld(true);
  city.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld);
      if (v.y < 0.6) continue;
      need = Math.max(need, halfWidth(v.z) + margin - side * (v.x - riverX(v.z)));
    }
  });
  return need;
}

// Lowest terrain height under every vertex at the base of the city (world y below `below`).
function groundUnder(city, below) {
  const v = new THREE.Vector3();
  let ground = Infinity;
  city.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld);
      if (v.y < below) ground = Math.min(ground, heightAt(v.x, v.z));
    }
  });
  return ground;
}

export function createLandmarks() {
  const group = new THREE.Group();
  const stations = [];

  CHAPTERS.forEach((ch) => {
    const z = -ch.t * LEN;
    const rx = riverX(z);
    const w = halfWidth(z);
    const side = ch.side;
    const bankPad = ch.id === 'ocean' ? 4 : 6.5;
    const x = rx + side * (w + bankPad);
    const y = Math.max(heightAt(x, z - 10), 0.25);

    const root = new THREE.Group();
    root.position.set(x, y, z - 10);
    root.rotation.y = Math.atan2(rx - x, 12);

    let footprint = null;
    if (ch.id !== 'ocean') {
      const city = new THREE.Group();
      const buildings = cityFor(ch.id);
      city.add(buildings);
      root.add(city);
      root.updateMatrixWorld(true);
      // The buildings step back onto the bank.
      const need = intrusion(buildings, side);
      if (need > 0) {
        const gx = x + side * need;
        buildings.position
          .add(new THREE.Vector3(side * need, 0, 0).applyQuaternion(root.quaternion.clone().invert()))
          .setY(Math.max(heightAt(gx, z - 10), 0.25) - y);
      }
      buildings.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(buildings);
      // The bank falls away towards the water, so drop the base to the lowest ground under it.
      const ground = groundUnder(buildings, box.min.y + 0.3);
      const sink = THREE.MathUtils.clamp(box.min.y - ground + 0.15, 0, 1.5);
      buildings.position.y -= sink;
      box.min.y -= sink;
      box.max.y -= sink;
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      footprint = [centre.x, centre.z, Math.max(size.x, size.z) * 0.5 + 4];
      root.remove(city);
      root.add(bakeStatic(city));
    }

    group.add(root);
    stations.push({ chapter: ch, root, x, y, z: z - 10, side, footprint });
  });

  return { group, stations };
}
