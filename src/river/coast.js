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
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // Lighthouse on a spit
  const lightHouse = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.9, 4.2, 48), new THREE.MeshStandardMaterial({ color: '#cfc6b8', roughness: 0.85 }));
  base.position.y = -0.9;
  base.castShadow = true;
  lightHouse.add(base);
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.5, 14, 64),
    new THREE.MeshStandardMaterial({ color: '#f2efe8', roughness: 0.75 }),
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
  const lanternRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.4, 1.6, 48),
    new THREE.MeshStandardMaterial({ color: '#222', metalness: 0.4, roughness: 0.4, emissive: '#ffb46b', emissiveIntensity: 0.35 }),
  );
  lanternRoom.position.y = 15.2;
  lightHouse.add(lanternRoom);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.4, 48), new THREE.MeshStandardMaterial({ color: '#2a2a28', metalness: 0.5, roughness: 0.4 }));
  roof.position.y = 16.6;
  lightHouse.add(roof);
  lightHouse.position.set(48, Math.max(heightAt(xMouth + 48, zMouth - 25), 0), -25);
  const tower3 = new THREE.Group();
  tower3.add(lightHouse);
  group.add(bakeStatic(tower3));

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
