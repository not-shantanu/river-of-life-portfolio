import { masonryMaterial } from './masonry.js';
import * as THREE from 'three';
import { LEN, riverX, heightAt } from './land.js';
import { rng } from '../lib/jsnoise.js';
import { rockGeometry, rockMaterial } from './rocks.js';
import buildCuttySark from '../vendor/railisland-cutty-sark.js';
import { bakeStatic } from '../core/bake.js';

/** What stands at the river's mouth: sea stacks, the lighthouse and a clipper heading out. */
export function createCoast(tex) {
  const group = new THREE.Group();
  const zMouth = -LEN * 0.97;
  const xMouth = riverX(zMouth);
  group.position.set(xMouth, 0, zMouth);

  // Sea stacks: wet, dark, no moss.
  const random = rng(77);
  const rockMat = rockMaterial(tex, { color: '#8a837a', moss: 0 });
  for (let i = 0; i < 8; i++) {
    const a = random() * Math.PI * 2;
    const rad = 28 + random() * 36;
    const size = 1.2 + random() * 2.8;
    const rock = new THREE.Mesh(rockGeometry(30 + i, 3), rockMat);
    rock.scale.set(size, size * (0.75 + random() * 0.35), size);
    rock.rotation.y = random() * Math.PI * 2;
    rock.position.set(Math.cos(a) * rad, -0.35, Math.sin(a) * rad * 0.7 - 5);
    // Keep the water behind the words open.
    if (rock.position.x < 0 && rock.position.z > 0) continue;
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // Lighthouse on a spit
  const lightHouse = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.9, 4.2, 48), masonryMaterial('#b9ae9c', { course: 0.55, joint: 0.3 }));
  base.position.y = -0.9;
  base.castShadow = true;
  lightHouse.add(base);
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.5, 14, 64),
    masonryMaterial('#f2efe8', { roughness: 0.75, streaks: 0.7 }),
  );
  tower.position.y = 8;
  tower.castShadow = true;
  lightHouse.add(tower);
  // Red bands
  for (const by of [4, 8, 12]) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(1.52 - by * 0.02, 1.55 - by * 0.02, 0.7, 64),
      new THREE.MeshStandardMaterial({ color: '#c23b2e', roughness: 0.7 }),
    );
    band.position.y = by;
    lightHouse.add(band);
  }
  const part = (geometry, color, x, y, z, rest = {}) => {
    const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...rest }));
    m.position.set(x, y, z);
    m.castShadow = true;
    lightHouse.add(m);
    return m;
  };
  // Gallery with a railing, a glazed lantern between mullions, a cap and a finial.
  part(new THREE.CylinderGeometry(1.9, 1.35, 0.5, 40), '#e8e3d8', 0, 15.1, 0);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    part(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6), '#34383a', Math.cos(a) * 1.78, 15.75, Math.sin(a) * 1.78);
  }
  for (const ry of [15.75, 16.12]) part(new THREE.TorusGeometry(1.78, 0.035, 6, 40).rotateX(Math.PI / 2), '#34383a', 0, ry, 0);
  part(new THREE.CylinderGeometry(0.92, 0.92, 1.5, 12), '#9fb9c4', 0, 16.1, 0, { roughness: 0.08, metalness: 0.75 });
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    part(new THREE.BoxGeometry(0.07, 1.5, 0.07), '#2f3436', Math.cos(a) * 0.95, 16.1, Math.sin(a) * 0.95);
  }
  part(new THREE.CylinderGeometry(0.22, 1.25, 0.95, 40), '#b23a2c', 0, 17.3, 0);
  part(new THREE.SphereGeometry(0.2, 16, 12), '#2f3436', 0, 17.92, 0);
  // Door and slit windows on the side that faces the river.
  part(new THREE.BoxGeometry(0.85, 1.7, 0.2), '#3d5a5c', 0, 2.05, 1.48);
  for (const wy of [6, 10, 13.2]) part(new THREE.BoxGeometry(0.34, 0.75, 0.2), '#26302f', 0, wy, 1.42 - wy * 0.018);
  // It stands on its own hump of rock, joined to the spit.
  for (const [mx, mz, ms, seed] of [[0.4, 0.2, 4.4, 7], [3.4, 1.8, 3.2, 12], [-3.2, 2.4, 2.8, 3], [1.2, -3.4, 3.4, 9], [-1, 3.8, 2.1, 21]]) {
    const mound = new THREE.Mesh(rockGeometry(seed, 3), rockMaterial(tex, { color: '#8a837a', moss: 0.2 }));
    mound.scale.set(ms, ms * 0.55, ms);
    mound.position.set(mx, -0.55, mz);
    mound.castShadow = mound.receiveShadow = true;
    lightHouse.add(mound);
  }
  lightHouse.position.set(48, Math.max(heightAt(xMouth + 48, zMouth - 25), 0), -25);
  const tower3 = new THREE.Group();
  tower3.add(lightHouse);
  tower3.traverse((o) => o.isMesh && (o.receiveShadow = true));
  group.add(tower3);

  // A clipper under full sail heading out to the open sea. Model waterline sits at y ≈ 6.3.
  const ship = buildCuttySark(THREE, [], false);
  const shipScale = 0.42;
  ship.scale.setScalar(shipScale);
  ship.position.set(-6, -0.1 - 6.3 * shipScale, -210);
  ship.rotation.y = 0.55;
  ship.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  const baked = new THREE.Group();
  baked.add(ship);
  group.add(bakeStatic(baked));

  group.updateMatrixWorld(true);
  return group;
}
