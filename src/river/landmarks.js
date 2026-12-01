import * as THREE from 'three';
import { CHAPTERS } from './story.js';
import { riverX, halfWidth, heightAt, LEN } from './land.js';
import { makeBoat } from '../core/props.js';
import { cityFor } from './cities.js';
import { smoothBox, smoothCyl, smoothSphere } from './smooth.js';
import { bakeStatic } from '../core/bake.js';

function pier(side) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#6b5340', roughness: 0.92 });
  const deck = smoothBox(2.0, 0.18, 7.0, wood, { radius: 0.04, segments: 4 });
  deck.position.set(0, 0.28, 0);
  g.add(deck);
  for (const z of [-2.8, -1, 1, 2.8]) {
    const post = smoothCyl(0.1, 0.14, 1.6, wood, 16);
    post.position.set(side * 0.7, -0.3, z);
    g.add(post);
  }
  return g;
}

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

function beacon(color) {
  const g = new THREE.Group();
  const pole = smoothCyl(0.06, 0.08, 3.4, new THREE.MeshStandardMaterial({ color: '#3a3a38', roughness: 0.7 }), 20);
  pole.position.y = 1.7;
  g.add(pole);
  const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.8, roughness: 0.3 });
  const lamp = smoothSphere(0.24, glow, { width: 28, height: 20 });
  lamp.position.y = 3.45;
  g.add(lamp);
  return { group: g, glow };
}

export function createLandmarks(labels) {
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
      // The buildings step back onto the bank; the pier stays out on the water.
      const need = intrusion(buildings, side);
      if (need > 0) {
        const gx = x + side * need;
        buildings.position
          .add(new THREE.Vector3(side * need, 0, 0).applyQuaternion(root.quaternion.clone().invert()))
          .setY(Math.max(heightAt(gx, z - 10), 0.25) - y);
      }
      buildings.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(buildings);
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      footprint = [centre.x, centre.z, Math.max(size.x, size.z) * 0.5 + 4];
      if (ch.id !== 'mumbai') {
        const dock = pier(side);
        dock.position.set(0, 0, 16);
        city.add(dock);
      }
      root.remove(city);
      root.add(bakeStatic(city));
    }

    const hue =
      { childhood: '#ffb46b', pune: '#9ad0c2', mumbai: '#ff8f6b', hyderabad: '#ffd27a', ocean: '#7ec8e3' }[ch.id] ||
      '#fff';
    const { group: lamp, glow } = beacon(hue);
    lamp.position.set(0, 0, ch.id === 'ocean' ? 4 : 14);
    // The beacon stands on the pier; Mumbai has neither, so the Gateway meets the water clean.
    if (ch.id !== 'mumbai') root.add(lamp);

    group.add(root);

    const lift = ch.id === 'mumbai' || ch.id === 'hyderabad' ? 14 : ch.id === 'ocean' ? 10 : 7;
    const anchor = new THREE.Vector3(x, y + lift, z - 10);
    const label = labels.add({
      world: 'hub',
      className: 'label-confluence',
      anchor,
      html: `<div class="label-body">
        <p class="mono dim" data-scramble>CHAPTER_${ch.numeral}</p>
        <p class="l-title" data-scramble>${ch.title.toUpperCase()}</p>
        <p class="mono dim">${ch.place} · ${ch.event}</p>
        <p class="l-cta mono">${ch.enterable ? '[ ENTER WORLD ]' : '[ THE MOUTH ]'}</p>
      </div>`,
    });

    stations.push({ chapter: ch, root, glow, label, anchor, x, y, z: z - 10, side, footprint });
  });

  const boat = makeBoat();
  boat.scale.setScalar(0.55);
  group.add(boat);

  return {
    group,
    stations,
    boat,
    update(t, camZ) {
      const z = camZ - 6;
      const x = riverX(z);
      const yaw = Math.atan2(riverX(z - 2) - riverX(z + 2), -4);
      boat.position.set(x, 0.12 + Math.sin(t * 2.2) * 0.03, z);
      boat.rotation.set(Math.sin(t * 1.7) * 0.05, yaw, Math.sin(t * 2.4) * 0.06);
      stations.forEach((s) => {
        const near = 1 - Math.min(1, Math.abs(camZ - s.z) / 90);
        s.glow.emissiveIntensity = 0.12 + near * 0.3;
      });
    },
    nearest(camZ, radius = 80) {
      let best = null;
      let bestD = radius;
      for (const s of stations) {
        const d = Math.abs(camZ - s.z);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      return best;
    },
  };
}
