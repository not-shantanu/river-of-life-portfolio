import * as THREE from 'three';
import buildGatewayOfIndia from '../vendor/railisland-gateway-of-india.js';
import { createCharminar } from './charminar.js';
import { createShaniwarWada } from './shaniwar.js';
import { createHouse } from './house.js';
import { smoothBox, smoothCyl, smoothSphere } from './smooth.js';

const mat = (hex, rough = 0.86, metal = 0.02) =>
  new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, envMapIntensity: 0.3 });

function lampPost(hex = '#ffb46b') {
  const g = new THREE.Group();
  const pole = smoothCyl(0.05, 0.07, 3.6, mat('#2a2a28', 0.6, 0.2), 24);
  pole.position.y = 1.8;
  g.add(pole);
  const arm = smoothCyl(0.03, 0.03, 0.7, mat('#2a2a28', 0.6, 0.2), 16);
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.25, 3.45, 0);
  g.add(arm);
  const bulb = smoothSphere(0.14, new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.25, roughness: 0.5 }), {
    width: 32,
    height: 24,
  });
  bulb.position.set(0.55, 3.35, 0);
  g.add(bulb);
  const light = new THREE.PointLight(hex, 0.35, 8, 2);
  light.position.copy(bulb.position);
  g.add(light);
  return g;
}

/** Mumbai — the Gateway alone on its promenade. */
export function mumbaiWaterfront() {
  const g = new THREE.Group();

  // Real-scale model (43 m wide); sized to sit between the promenade and the street behind it.
  const gate = buildGatewayOfIndia(THREE);
  gate.scale.setScalar(0.48);
  gate.position.set(0, 0, 2.5);
  gate.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  g.add(gate);

  const prom = smoothBox(28, 0.35, 12, mat('#8f8a82', 0.95), { radius: 0.04, segments: 4 });
  prom.position.set(0, 0.1, 12);
  g.add(prom);
  for (let i = 0; i < 14; i++) {
    const post = smoothCyl(0.06, 0.06, 1.0, mat('#4a4844'), 16);
    post.position.set(-13 + i * 2, 0.7, 17.5);
    g.add(post);
  }
  const rail = smoothBox(28, 0.08, 0.08, mat('#4a4844', 0.5, 0.3), { radius: 0.02, segments: 3 });
  rail.position.set(0, 1.15, 17.5);
  g.add(rail);

  for (let i = 0; i < 9; i++) {
    const lamp = lampPost('#ffb07a');
    lamp.position.set(-12 + i * 3, 0, 16.5);
    g.add(lamp);
  }

  g.scale.setScalar(1.55);
  return g;
}

/** Pune — Shaniwar Wada with the Delhi Darwaza facing the river. */
export function puneFort() {
  const g = new THREE.Group();
  // Metres, with the enclosure compressed; sized to match the Gateway.
  const wada = createShaniwarWada();
  wada.scale.setScalar(0.6);
  wada.position.set(0, 0, -1);
  g.add(wada);

  // Lamps along the walk between the Delhi Darwaza and the fountain.
  for (const z of [9.5, 11.8]) {
    for (const x of [-2, 2]) {
      const lamp = lampPost('#cfe8e0');
      lamp.position.set(x, 0, z);
      g.add(lamp);
    }
  }
  g.scale.setScalar(1.15);
  return g;
}

export function hyderabadQuarter() {
  const g = new THREE.Group();
  // Real-scale model (20 m square, 56 m minarets), sized to match the Gateway.
  const landmark = createCharminar();
  landmark.scale.setScalar(0.62);
  g.add(landmark);

  const plaza = smoothCyl(11.5, 11.5, 0.3, mat('#c4b49a', 0.95), 64);
  plaza.position.y = 0.1;
  g.add(plaza);

  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const lamp = lampPost('#ffd27a');
    lamp.position.set(Math.cos(a) * 10.5, 0, Math.sin(a) * 10.5);
    g.add(lamp);
  }
  g.scale.setScalar(1.2);
  return g;
}

/** Nanded — the family house, from its street elevation. */
export function childhoodVillage() {
  const g = new THREE.Group();
  g.add(createHouse());
  g.scale.setScalar(1.15);
  return g;
}

export function cityFor(id) {
  if (id === 'mumbai') return mumbaiWaterfront();
  if (id === 'pune') return puneFort();
  if (id === 'hyderabad') return hyderabadQuarter();
  return childhoodVillage();
}
