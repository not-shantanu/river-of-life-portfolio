import * as THREE from 'three';
import { noise } from '../lib/noise.js';

// Atmospheric inner-world chambers for Pune / Mumbai / Hyderabad.
// Childhood uses the ink diorama; these hold the enter/exit ritual at high craft
// until each city gets its own full build.

export function createChamber(renderer, labels, conf) {
  const { id, title, place, line, skyTop, horizon, fog, accent, ground } = conf;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(fog, 0.045);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  camera.position.set(0, 8, 18);

  const hemi = new THREE.HemisphereLight(skyTop, ground, 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1dd', 1.8);
  sun.position.set(8, 14, 6);
  sun.castShadow = true;
  scene.add(sun);

  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color(skyTop) },
      uHorizon: { value: new THREE.Color(horizon) },
      uBelow: { value: new THREE.Color(fog) },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBelow; varying vec3 vP;
      void main(){
        float h = normalize(vP).y;
        vec3 c = mix(uHorizon, uTop, smoothstep(0.0, 0.55, h));
        c = mix(c, uBelow, smoothstep(-0.02, -0.45, h));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(80, 32, 16), skyMat));

  // Floating berm
  const island = new THREE.Group();
  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(7.5, 8.2, 1.2, 8),
    new THREE.MeshLambertMaterial({ color: ground }),
  );
  top.position.y = 0.2;
  top.receiveShadow = true;
  top.castShadow = true;
  island.add(top);
  const strata = new THREE.Mesh(
    new THREE.CylinderGeometry(8.2, 5.5, 3.2, 8),
    new THREE.MeshLambertMaterial({ color: '#8a6a4e', flatShading: true }),
  );
  strata.position.y = -1.6;
  strata.castShadow = true;
  island.add(strata);
  scene.add(island);

  // Simple skyline blocks — density tells the city.
  const dens = id === 'mumbai' ? 18 : id === 'hyderabad' ? 12 : 9;
  const blockMat = new THREE.MeshLambertMaterial({ color: '#e6d8c2' });
  const roofMat = new THREE.MeshLambertMaterial({ color: accent });
  for (let i = 0; i < dens; i++) {
    const a = (i / dens) * Math.PI * 2 + (i % 3) * 0.2;
    const r = 2.2 + (i % 5) * 0.7;
    const h = 1.2 + (i % 7) * (id === 'mumbai' ? 0.85 : 0.45);
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, h, 1.1), blockMat);
    b.position.set(Math.cos(a) * r, h / 2 + 0.7, Math.sin(a) * r);
    b.castShadow = true;
    b.receiveShadow = true;
    island.add(b);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 1.15), roofMat);
    roof.position.set(b.position.x, h + 0.8, b.position.z);
    island.add(roof);
  }

  // Ring river around the berm
  const waterMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDeep: { value: new THREE.Color('#1d4b5c') }, uShallow: { value: new THREE.Color('#4a8a96') } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; varying vec2 vUv;
      ${noise}
      void main(){
        float d = length(vUv - 0.5);
        float band = smoothstep(0.28, 0.34, d) * (1.0 - smoothstep(0.46, 0.5, d));
        if (band < 0.01) discard;
        float n = snoise(vec3(vUv * 12.0, uTime * 0.4));
        vec3 col = mix(uShallow, uDeep, smoothstep(0.32, 0.44, d));
        col += n * 0.05;
        gl_FragColor = vec4(col, 0.85);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.8, 10.5, 64), waterMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  scene.add(ring);

  const label = labels.add({
    world: id,
    className: 'label-card',
    anchor: new THREE.Vector3(0, 3.2, 0),
    html: `<div class="pin"></div><div class="card"><span class="tab" style="background:${accent}">${place.toUpperCase()}</span>
      <p>${title}</p><small>${line}</small></div>`,
  });
  label.visible = true;

  let local = 0;
  return {
    name: id,
    tone: 0,
    scene,
    camera,
    playIntro() {},
    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    update(t, dt, p) {
      local = p;
      waterMat.uniforms.uTime.value = t;
      const az = -0.6 + local * 1.8;
      const dist = 16 - local * 4;
      camera.position.set(Math.cos(az) * dist, 7 + local * 2, Math.sin(az) * dist);
      camera.lookAt(0, 1.5, 0);
      island.rotation.y = t * 0.03;
      return {};
    },
    render(r, target) {
      r.setRenderTarget(target);
      r.clear();
      r.render(scene, camera);
    },
  };
}

export const CHAMBER_CONF = {
  pune: {
    id: 'pune',
    title: 'Pune',
    place: 'Pune',
    line: 'Monsoon banks. Red earth. The first hard lessons.',
    skyTop: '#6e7c86',
    horizon: '#c5d0cb',
    fog: '#a9b5b0',
    accent: '#c45c3a',
    ground: '#5f8a45',
  },
  mumbai: {
    id: 'mumbai',
    title: 'Mumbai',
    place: 'Mumbai',
    line: 'Tide, pressure, and light that never quite sleeps.',
    skyTop: '#33467a',
    horizon: '#f2a57d',
    fog: '#b89a98',
    accent: '#ff8f6b',
    ground: '#6a7a48',
  },
  hyderabad: {
    id: 'hyderabad',
    title: 'Hyderabad',
    place: 'Hyderabad',
    line: 'Warmer light. Clearer craft. Still flowing.',
    skyTop: '#6886b8',
    horizon: '#ffd08c',
    fog: '#e8cfa6',
    accent: '#e0a24a',
    ground: '#8a9a48',
  },
};
