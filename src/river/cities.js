import * as THREE from 'three';
import buildGatewayOfIndia from '../vendor/railisland-gateway-of-india.js';
import { createCharminar } from './charminar.js';
import { createShaniwarWada } from './shaniwar.js';
import { createHouse } from './house.js';
import { masonryMaterial } from './masonry.js';

// The bought-in Gateway model comes in flat paint colours. Its real stone is yellow Kharodi basalt.
const STONE = new Map();
function gatewayStone(material) {
  if (STONE.has(material)) return STONE.get(material);
  const hsl = material.color.getHSL({}, THREE.SRGBColorSpace);
  let next = material;
  if (hsl.l < 0.2 || material.metalness > 0.3) next = material;
  else if (hsl.s < 0.13) next = masonryMaterial('#3f372d', { streaks: 0.3 });
  else {
    const color = material.color.clone().setHSL(hsl.h, hsl.s * 0.72, Math.min(hsl.l * 0.94, 0.6), THREE.SRGBColorSpace);
    next = masonryMaterial(color, { course: 0.62, joint: 0.3, streaks: 0.8 });
  }
  STONE.set(material, next);
  return next;
}

/** Mumbai — the Gateway alone on the bank. */
export function mumbaiWaterfront() {
  const g = new THREE.Group();

  // Real-scale model (43 m wide); sized to sit on the bank.
  const gate = buildGatewayOfIndia(THREE);
  gate.scale.setScalar(0.48);
  gate.position.set(0, 0, 2.5);
  gate.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.material = Array.isArray(o.material) ? o.material.map(gatewayStone) : gatewayStone(o.material);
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
  landmark.scale.setScalar(0.56);
  // Set back down-river, so all four minarets fit the frame when the boat arrives.
  landmark.position.set(-3, 0, -13);
  g.add(landmark);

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
