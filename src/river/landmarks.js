import * as THREE from 'three';
import { CHAPTERS } from './story.js';
import { riverX, halfWidth, heightAt, LEN } from './land.js';
import { makeBoat } from '../core/props.js';
import { cityFor } from './cities.js';

function pier(side) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#6b5340', roughness: 0.92 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.18, 7.0), wood);
  deck.position.set(0, 0.28, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);
  for (const z of [-2.8, -1, 1, 2.8]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.6, 6), wood);
    post.position.set(side * 0.7, -0.3, z);
    post.castShadow = true;
    g.add(post);
  }
  return g;
}

function beacon(color) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 3.4, 6),
    new THREE.MeshStandardMaterial({ color: '#3a3a38', roughness: 0.7 }),
  );
  pole.position.y = 1.7;
  g.add(pole);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 12, 10),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.8, roughness: 0.3 }),
  );
  lamp.position.y = 3.45;
  g.add(lamp);
  const light = new THREE.PointLight(color, 3.0, 24, 2);
  light.position.y = 3.45;
  g.add(light);
  return { group: g, light };
}

export function createLandmarks(labels) {
  const group = new THREE.Group();
  const stations = [];

  CHAPTERS.forEach((ch) => {
    const z = -ch.t * LEN;
    const rx = riverX(z);
    const w = halfWidth(z);
    const side = ch.side;
    // Ocean sits on the spit — closer to channel center.
    const bankPad = ch.id === 'ocean' ? 4 : 6.5;
    const x = rx + side * (w + bankPad);
    const y = Math.max(heightAt(x, z - 10), 0.25);

    const root = new THREE.Group();
    root.position.set(x, y, z - 10);
    root.rotation.y = Math.atan2(rx - x, 12);

    if (ch.id !== 'ocean') {
      root.add(cityFor(ch.id));
      const dock = pier(side);
      dock.position.set(0, 0, 16);
      root.add(dock);
    }

    const hue =
      { childhood: '#ffb46b', pune: '#9ad0c2', mumbai: '#ff8f6b', hyderabad: '#ffd27a', ocean: '#7ec8e3' }[ch.id] ||
      '#fff';
    const { group: lamp, light } = beacon(hue);
    lamp.position.set(0, 0, ch.id === 'ocean' ? 4 : 14);
    root.add(lamp);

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

    stations.push({ chapter: ch, root, light, label, anchor, x, y, z: z - 10, side });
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
        s.light.intensity = 0.7 + near * 3.5;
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
