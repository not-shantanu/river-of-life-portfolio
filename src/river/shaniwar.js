import * as THREE from 'three';
import { makeStoneMaps } from './stoneTex.js';
import { cast, smoothBox, smoothCyl, smoothTorus } from './smooth.js';

const basalt = makeStoneMaps({ color: '#6a6560', grit: 0.16, size: 512 });
const brick = makeStoneMaps({ color: '#8a4a38', grit: 0.1, size: 512 });

function stone(maps, rough = 0.88) {
  return new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: maps.map,
    roughnessMap: maps.rough,
    roughness: rough,
    metalness: 0.04,
    envMapIntensity: 0.25,
  });
}

/**
 * Shaniwar Wada — Pune.
 * What survives: perimeter wall, nine bastions, Dilli Darwaza (north, spiked doors,
 * nagarkhana above), garden court + fountain. Palace itself burned in 1828.
 */
export function createShaniwarWada() {
  const g = new THREE.Group();
  const rock = stone(basalt, 0.9);
  const fired = stone(brick, 0.86);
  const wood = new THREE.MeshStandardMaterial({ color: '#4a3024', roughness: 0.82, metalness: 0.08 });
  const spikeM = new THREE.MeshStandardMaterial({ color: '#8a8e92', roughness: 0.35, metalness: 0.85, envMapIntensity: 0.8 });
  const lawn = new THREE.MeshStandardMaterial({ color: '#5f8a42', roughness: 0.95 });
  const water = new THREE.MeshStandardMaterial({
    color: '#3a7a88',
    roughness: 0.12,
    metalness: 0.35,
    envMapIntensity: 0.9,
  });

  // Enclosure — stone base + brick upper (Nanasaheb fortification)
  const wallH = 5.2;
  const span = 22;
  for (const [x, z, w, d] of [
    [0, -span / 2, span, 1.15],
    [0, span / 2, span, 1.15],
    [-span / 2, 0, 1.15, span],
    [span / 2, 0, 1.15, span],
  ]) {
    const base = smoothBox(w, wallH * 0.45, d, rock, { radius: 0.06, segments: 4 });
    base.position.set(x, wallH * 0.22, z);
    g.add(base);
    const upper = smoothBox(w * 0.98, wallH * 0.55, d * 0.92, fired, { radius: 0.05, segments: 4 });
    upper.position.set(x, wallH * 0.72, z);
    g.add(upper);
    // Crenellations
    const alongX = Math.abs(w) > Math.abs(d);
    const n = alongX ? 9 : 9;
    for (let i = 0; i < n; i++) {
      const merlon = smoothBox(0.7, 0.7, 0.85, fired, { radius: 0.04, segments: 3 });
      const t = (i / (n - 1) - 0.5) * (alongX ? w : d) * 0.85;
      merlon.position.set(alongX ? x + t : x, wallH + 0.35, alongX ? z : z + t);
      g.add(merlon);
    }
  }

  // Nine bastions — corners + mid-walls (skip front-center for the gate)
  const bastions = [
    [-span / 2, -span / 2],
    [span / 2, -span / 2],
    [-span / 2, span / 2],
    [span / 2, span / 2],
    [0, -span / 2],
    [-span / 2, 0],
    [span / 2, 0],
    [-span * 0.25, span / 2],
    [span * 0.25, span / 2],
  ];
  bastions.forEach(([bx, bz], i) => {
    if (i === 4) return; // gate occupies north-center (we face +Z as "front" toward river)
    const bast = smoothCyl(1.55, 1.7, wallH + 0.6, rock, 8);
    bast.position.set(bx, (wallH + 0.6) / 2, bz);
    g.add(bast);
    const lip = smoothCyl(1.85, 1.85, 0.28, fired, 8);
    lip.position.set(bx, wallH + 0.2, bz);
    g.add(lip);
  });

  // Dilli Darwaza — Dakhani arch, nagarkhana above, spiked doors
  const gate = new THREE.Group();
  gate.position.set(0, 0, span / 2);

  const pierL = smoothBox(1.6, 6.2, 2.4, rock, { radius: 0.08, segments: 5 });
  pierL.position.set(-2.3, 3.1, 0);
  gate.add(pierL);
  const pierR = pierL.clone();
  pierR.position.x = 2.3;
  gate.add(pierR);

  const arch = smoothTorus(1.7, 0.32, fired, { radial: 16, tubular: 48, arc: Math.PI });
  arch.rotation.z = Math.PI;
  arch.position.set(0, 4.5, 1.15);
  gate.add(arch);
  const archB = arch.clone();
  archB.position.z = -1.15;
  gate.add(archB);

  // Spiked double doors
  for (const sx of [-0.72, 0.72]) {
    const door = smoothBox(1.35, 3.6, 0.18, wood, { radius: 0.04, segments: 3 });
    door.position.set(sx, 1.9, 1.2);
    gate.add(door);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 4; c++) {
        const spike = cast(new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 6), spikeM));
        spike.rotation.x = Math.PI / 2;
        spike.position.set(sx - 0.45 + c * 0.28, 0.7 + r * 0.55, 1.38);
        gate.add(spike);
      }
    }
  }
  // Small wicket in the right leaf
  const wicket = smoothBox(0.42, 0.9, 0.08, new THREE.MeshStandardMaterial({ color: '#2a1c14', roughness: 0.9 }), {
    radius: 0.03,
    segments: 2,
  });
  wicket.position.set(0.95, 1.15, 1.32);
  gate.add(wicket);

  // Nagarkhana — music gallery over the gate
  const nagar = smoothBox(6.4, 1.6, 2.8, fired, { radius: 0.08, segments: 5 });
  nagar.position.set(0, 6.5, 0);
  gate.add(nagar);
  for (let i = 0; i < 5; i++) {
    const opening = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.7),
      new THREE.MeshStandardMaterial({ color: '#1a1410', roughness: 0.9 }),
    );
    opening.position.set(-1.6 + i * 0.8, 6.55, 1.42);
    gate.add(opening);
  }
  const roof = smoothBox(6.8, 0.28, 3.1, wood, { radius: 0.04, segments: 3 });
  roof.position.set(0, 7.4, 0);
  gate.add(roof);

  g.add(gate);

  // Garden court — lawn, lotus fountain (Hazari Karanje echo), ruined plinth
  const court = new THREE.Mesh(new THREE.CircleGeometry(7.2, 48), lawn);
  court.rotation.x = -Math.PI / 2;
  court.position.y = 0.08;
  court.receiveShadow = true;
  g.add(court);

  const basin = smoothCyl(2.2, 2.2, 0.25, rock, 32);
  basin.position.y = 0.2;
  g.add(basin);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.85, 40), water);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.34;
  g.add(pool);
  const jet = smoothCyl(0.08, 0.12, 1.1, water, 12);
  jet.position.y = 0.8;
  g.add(jet);

  // Burned palace footprint — stone plinth only
  const plinth = smoothBox(6.5, 0.45, 4.2, rock, { radius: 0.06, segments: 4 });
  plinth.position.set(0, 0.25, -4.5);
  g.add(plinth);
  for (const [px, pz] of [
    [-2.4, -3.2],
    [2.4, -3.2],
    [-2.4, -5.8],
    [2.4, -5.8],
  ]) {
    const col = smoothCyl(0.22, 0.28, 2.4, wood, 16);
    col.position.set(px, 1.5, pz);
    g.add(col);
  }

  g.scale.setScalar(1.15);
  return g;
}
