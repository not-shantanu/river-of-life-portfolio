import * as THREE from 'three';
import buildGatewayOfIndia from '../vendor/railisland-gateway-of-india.js';
import { createCharminar } from './charminar.js';
import { createShaniwarWada } from './shaniwar.js';
import { createHouse } from './house.js';
import { smoothCyl } from './smooth.js';

const mat = (hex, rough = 0.86, metal = 0.02) =>
  new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, envMapIntensity: 0.3 });

/** Mumbai — the Gateway alone on the bank. */
export function mumbaiWaterfront() {
  const g = new THREE.Group();

  // Real-scale model (43 m wide); sized to sit on the bank.
  const gate = buildGatewayOfIndia(THREE);
  gate.scale.setScalar(0.48);
  gate.position.set(0, 0, 2.5);
  gate.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  g.add(gate);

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

  g.scale.setScalar(1.15);
  return g;
}

export function hyderabadQuarter() {
  const g = new THREE.Group();
  // Real-scale model (20 m square, 48 m minarets), sized to match the Gateway.
  const landmark = createCharminar();
  landmark.scale.setScalar(0.62);
  g.add(landmark);

  const plaza = smoothCyl(11.5, 11.5, 0.3, mat('#c4b49a', 0.95), 64);
  plaza.position.y = 0.1;
  g.add(plaza);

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
