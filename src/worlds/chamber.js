import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { noise } from '../lib/noise.js';
import { createCharminar } from '../river/charminar.js';

const std = (hex, rough = 0.86, metal = 0.04, extra = {}) =>
  new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, envMapIntensity: 0.4, ...extra });

function cast(m) {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function roundBox(w, h, d, mat, r = 0.06) {
  return cast(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat));
}

function makeSky(skyTop, horizon, fog) {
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
  return new THREE.Mesh(new THREE.SphereGeometry(80, 64, 32), skyMat);
}

function makeWater(deep, shallow) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(deep) },
      uShallow: { value: new THREE.Color(shallow) },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; varying vec2 vUv;
      ${noise}
      void main(){
        float d = length(vUv - 0.5);
        float band = smoothstep(0.26, 0.33, d) * (1.0 - smoothstep(0.48, 0.55, d));
        if (band < 0.01) discard;
        float n = snoise(vec3(vUv * 14.0, uTime * 0.45));
        float foam = smoothstep(0.78, 0.95, snoise(vec3(vUv * 22.0, uTime * 0.7)));
        vec3 col = mix(uShallow, uDeep, smoothstep(0.3, 0.48, d));
        col = mix(col, vec3(0.92, 0.96, 0.98), foam * 0.35 * band);
        col += n * 0.04;
        gl_FragColor = vec4(col, 0.88);
      }`,
    transparent: true,
    depthWrite: false,
  });
}

function pinLabel(labels, world, anchor, tab, color, title, note) {
  return labels.add({
    world,
    className: 'label-card',
    anchor,
    html: `<span class="pin"></span><div class="card"><span class="tab" style="--tab:${color};background:${color}">${tab}</span><p>${title}</p><small>${note}</small></div>`,
  });
}

/* ---------- PUNE: monsoon campus + studios ---------- */
function buildPune(scene, conf, labels) {
  const root = new THREE.Group();
  const laterite = std('#a65a3a', 0.92);
  const stone = std('#7a7368', 0.9);
  const cream = std('#e8d7bc', 0.88);
  const roof = std(conf.accent, 0.85);

  const ground = cast(new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.8, 1.0, 48), std(conf.ground, 0.95)));
  ground.position.y = 0.15;
  root.add(ground);
  const cliff = cast(new THREE.Mesh(new THREE.CylinderGeometry(8.8, 5.2, 3.4, 48), laterite));
  cliff.position.y = -1.7;
  root.add(cliff);

  // Fort wall remnant
  const wall = roundBox(10, 2.4, 0.7, stone, 0.08);
  wall.position.set(0, 1.5, -4.2);
  root.add(wall);
  for (let i = 0; i < 5; i++) {
    const merlon = roundBox(1.2, 0.7, 0.85, stone, 0.06);
    merlon.position.set(-4 + i * 2, 2.95, -4.2);
    root.add(merlon);
  }

  // Studio houses with pitched roofs (Vitamin D / Cling vibe)
  const studios = [
    { x: -3.2, z: 1.5, label: 'EPSILON', note: 'First paid marks — graphic intern.' },
    { x: 0.2, z: 2.2, label: 'CLING', note: 'UI designer. Screens that had to ship.' },
    { x: 3.4, z: 1.2, label: 'VITAMIN D', note: 'E-learning, CRM, design systems.' },
  ];
  studios.forEach((s, i) => {
    const h = 1.8 + i * 0.25;
    const body = roundBox(2.2, h, 2.0, cream, 0.08);
    body.position.set(s.x, h / 2 + 0.55, s.z);
    root.add(body);
    const r = cast(new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.95, 4), roof));
    r.rotation.y = Math.PI / 4;
    r.position.set(s.x, h + 0.95, s.z);
    root.add(r);
    const glow = new THREE.PointLight(conf.accent, 0.9, 6, 2);
    glow.position.set(s.x, 1.4, s.z + 1.2);
    root.add(glow);
  });

  // VIIT campus marker
  const campus = roundBox(2.8, 0.35, 1.4, std('#2a3438', 0.7, 0.2), 0.05);
  campus.position.set(-4.5, 0.75, -1.2);
  root.add(campus);
  const flag = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.4, 12), std('#3a3a38')));
  flag.position.set(-5.4, 1.9, -1.2);
  root.add(flag);

  // Monsoon mist particles
  const mistGeo = new THREE.BufferGeometry();
  const mistPos = new Float32Array(80 * 3);
  for (let i = 0; i < 80; i++) {
    mistPos.set([(Math.random() - 0.5) * 16, 1 + Math.random() * 6, (Math.random() - 0.5) * 16], i * 3);
  }
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  const mist = new THREE.Points(
    mistGeo,
    new THREE.PointsMaterial({ color: '#cfe0e6', size: 0.18, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  root.add(mist);

  scene.add(root);

  const spots = [
    pinLabel(labels, 'pune', new THREE.Vector3(0, 3.6, -4.2), 'FORT', conf.accent, 'DECCAN EDGE', 'Red earth. Walls that taught patience.'),
    pinLabel(labels, 'pune', new THREE.Vector3(-3.2, 3.2, 1.5), 'STUDIO', '#c45c3a', 'EPSILON → CLING', 'Visual to UI — craft getting sharper.'),
    pinLabel(labels, 'pune', new THREE.Vector3(3.4, 3.2, 1.2), 'SYSTEMS', '#9ad0c2', 'STUDIO VITAMIN D', 'E-learning · CRM · A/B tests · personas.'),
    pinLabel(labels, 'pune', new THREE.Vector3(-4.5, 2.2, -1.2), 'CAMPUS', '#6e8aaa', 'VIIT · BTECH MECH', '2019 — 2023. MESA-VIT nights.'),
  ];

  return { root, mist, spots, waterDeep: '#3d5c58', waterShallow: '#6a9a8e' };
}

/* ---------- MUMBAI: night pressure + Tiny Command graph ---------- */
function buildMumbai(scene, conf, labels) {
  const root = new THREE.Group();
  const asphalt = std('#3a3a42', 0.95);
  const glass = std('#1a2230', 0.25, 0.55, { emissive: '#ff8f6b', emissiveIntensity: 0.15 });
  const wall = std('#d5c8b4', 0.88);

  const ground = cast(new THREE.Mesh(new THREE.CylinderGeometry(8.0, 8.5, 0.9, 48), asphalt));
  ground.position.y = 0.2;
  root.add(ground);
  const strata = cast(new THREE.Mesh(new THREE.CylinderGeometry(8.5, 5.0, 3.0, 48), std('#4a4540')));
  strata.position.y = -1.5;
  root.add(strata);

  // Dense glowing midrises
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 2.8 + (i % 4) * 0.55;
    const h = 2.2 + (i % 6) * 0.95;
    const b = roundBox(1.0, h, 1.0, wall, 0.05);
    b.position.set(Math.cos(a) * r, h / 2 + 0.65, Math.sin(a) * r);
    root.add(b);
    for (let row = 0; row < Math.floor(h / 0.7); row++) {
      for (const side of [-1, 1]) {
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(0.22, 0.28),
          new THREE.MeshStandardMaterial({
            color: '#0a1018',
            emissive: i % 3 === 0 ? '#ff9a55' : '#7ec8ff',
            emissiveIntensity: 0.55 + (row % 2) * 0.25,
            roughness: 0.3,
          }),
        );
        win.position.set(b.position.x + side * 0.52, 1.0 + row * 0.7, b.position.z);
        win.lookAt(0, win.position.y, 0);
        root.add(win);
      }
    }
  }

  // Tiny Command — floating node graph centerpiece
  const graph = new THREE.Group();
  graph.position.set(0, 2.8, 0);
  const nodeMat = [
    std('#ff8f6b', 0.4, 0.2, { emissive: '#ff8f6b', emissiveIntensity: 0.7 }),
    std('#7ec8ff', 0.4, 0.2, { emissive: '#4a9ad4', emissiveIntensity: 0.6 }),
    std('#c9f07a', 0.4, 0.2, { emissive: '#8aba40', emissiveIntensity: 0.55 }),
  ];
  const nodes = [
    { p: new THREE.Vector3(0, 0.6, 0), m: 0, name: 'WORKFLOWS' },
    { p: new THREE.Vector3(-1.6, 0, 0.8), m: 1, name: 'FORMS' },
    { p: new THREE.Vector3(1.5, 0.2, 0.9), m: 2, name: 'TABLES' },
    { p: new THREE.Vector3(-0.2, -0.4, -1.4), m: 1, name: 'AI' },
    { p: new THREE.Vector3(1.1, 1.1, -0.8), m: 0, name: 'TEST' },
  ];
  const nodeMeshes = [];
  nodes.forEach((n) => {
    const s = cast(new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 18), nodeMat[n.m]));
    s.position.copy(n.p);
    graph.add(s);
    nodeMeshes.push(s);
    const light = new THREE.PointLight(n.m === 0 ? '#ff8f6b' : n.m === 1 ? '#7ec8ff' : '#c9f07a', 1.2, 5, 2);
    light.position.copy(n.p);
    graph.add(light);
  });
  // Links
  const linkMat = new THREE.MeshBasicMaterial({ color: '#ffe0c0', transparent: true, opacity: 0.55 });
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if ((i + j) % 2 === 0) continue;
      const a = nodes[i].p;
      const b = nodes[j].p;
      const dir = b.clone().sub(a);
      const len = dir.length();
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 8), linkMat);
      tube.position.copy(a).add(b).multiplyScalar(0.5);
      tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      graph.add(tube);
    }
  }
  root.add(graph);

  // Neon ring road glow
  const neon = new THREE.Mesh(
    new THREE.TorusGeometry(6.2, 0.04, 8, 64),
    new THREE.MeshStandardMaterial({ color: '#ff8f6b', emissive: '#ff6a40', emissiveIntensity: 1.4, roughness: 0.35 }),
  );
  neon.rotation.x = Math.PI / 2;
  neon.position.y = 0.55;
  root.add(neon);

  scene.add(root);

  const spots = [
    pinLabel(labels, 'mumbai', new THREE.Vector3(0, 4.2, 0), 'PRODUCT', '#ff8f6b', 'TINY COMMAND', 'Forms · Workflows · Tables — 14 months.'),
    pinLabel(labels, 'mumbai', new THREE.Vector3(-1.6, 3.4, 0.8), 'UX', '#7ec8ff', '500+ TESTERS', '15+ features. Feedback into craft.'),
    pinLabel(labels, 'mumbai', new THREE.Vector3(3.5, 3.8, 2.5), 'TEAM', '#c9f07a', 'MENTOR POD', '1 product + 2 visual designers.'),
    pinLabel(labels, 'mumbai', new THREE.Vector3(-4, 2.5, -3), 'CITY', '#ffb07a', 'INSTINCT · MUMBAI', 'Tide, pressure, AI prototyping.'),
  ];

  return { root, graph, nodeMeshes, spots, waterDeep: '#1a3350', waterShallow: '#3a6a8a' };
}

/* ---------- HYDERABAD: warm plaza + Seismic craft + maker dock ---------- */
function buildHyderabad(scene, conf, labels) {
  const root = new THREE.Group();
  const sand = std('#c4b49a', 0.94);
  const rose = std('#c99472', 0.82);
  const gold = std('#e0a24a', 0.35, 0.7, { emissive: '#804010', emissiveIntensity: 0.2 });

  const plaza = cast(new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.0, 0.85, 64), sand));
  plaza.position.y = 0.2;
  root.add(plaza);
  const strata = cast(new THREE.Mesh(new THREE.CylinderGeometry(9.0, 5.5, 3.1, 48), std('#8a6a48')));
  strata.position.y = -1.55;
  root.add(strata);

  // Mini Charminar as heart of the world
  const char = createCharminar();
  char.scale.setScalar(0.28);
  char.position.set(0, 0.55, 0);
  root.add(char);

  // Design-system floating cards (Highspot → Seismic)
  const cards = [
    { x: -4.2, z: 2.0, c: '#5b6cff', t: 'CMS', n: 'Content engine.' },
    { x: -3.6, z: -2.4, c: '#ff8f6b', t: 'ANALYTICS', n: 'Actionable insight.' },
    { x: 4.0, z: 1.6, c: '#7ec8ff', t: 'AI AUDIO', n: 'Content → podcast.' },
    { x: 3.5, z: -2.8, c: '#e0a24a', t: 'DS', n: 'Global design system.' },
  ];
  cards.forEach((card, i) => {
    const panel = roundBox(1.6, 1.1, 0.12, std('#1e2430', 0.55, 0.15, { emissive: card.c, emissiveIntensity: 0.25 }), 0.08);
    panel.position.set(card.x, 2.2 + (i % 2) * 0.35, card.z);
    panel.lookAt(0, 2.2, 0);
    root.add(panel);
    const rim = new THREE.PointLight(card.c, 1.1, 5, 2);
    rim.position.copy(panel.position).add(new THREE.Vector3(0, 0.2, 0));
    root.add(rim);
  });

  // Maker dock — SearchQuik + Gridport
  const dock = roundBox(3.2, 0.25, 1.6, std('#2a2a28', 0.8), 0.05);
  dock.position.set(0, 0.7, 5.2);
  root.add(dock);
  const sq = roundBox(1.2, 0.7, 0.15, std('#111', 0.5, 0.2, { emissive: '#f5d76e', emissiveIntensity: 0.45 }), 0.04);
  sq.position.set(-0.7, 1.2, 5.2);
  root.add(sq);
  const gp = roundBox(1.2, 0.7, 0.15, std('#111', 0.5, 0.2, { emissive: '#a78bfa', emissiveIntensity: 0.45 }), 0.04);
  gp.position.set(0.7, 1.2, 5.2);
  root.add(gp);

  // Warm lamps around plaza
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pole = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.2, 12), std('#3a3a38')));
    pole.position.set(Math.cos(a) * 6.2, 1.4, Math.sin(a) * 6.2);
    root.add(pole);
    const bulb = cast(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 16, 12),
        new THREE.MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffd27a', emissiveIntensity: 1.6, roughness: 0.3 }),
      ),
    );
    bulb.position.set(Math.cos(a) * 6.2, 2.55, Math.sin(a) * 6.2);
    root.add(bulb);
    const pl = new THREE.PointLight('#ffd27a', 1.0, 7, 2);
    pl.position.copy(bulb.position);
    root.add(pl);
  }

  // Soft gold dust
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(100 * 3);
  for (let i = 0; i < 100; i++) dustPos.set([(Math.random() - 0.5) * 14, 1 + Math.random() * 5, (Math.random() - 0.5) * 14], i * 3);
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({ color: '#ffd08c', size: 0.08, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  root.add(dust);

  scene.add(root);

  const spots = [
    pinLabel(labels, 'hyderabad', new THREE.Vector3(0, 5.2, 0), 'NOW', conf.accent, 'SEISMIC · PD II', 'Highspot → Seismic. Still flowing.'),
    pinLabel(labels, 'hyderabad', new THREE.Vector3(-4.2, 3.4, 2.0), 'CRAFT', '#5b6cff', 'CONTENT + ANALYTICS', 'Engines that turn data into action.'),
    pinLabel(labels, 'hyderabad', new THREE.Vector3(4.0, 3.4, 1.6), 'AI', '#7ec8ff', 'AUDIO WORKFLOWS', 'Summaries & podcasts from content.'),
    pinLabel(labels, 'hyderabad', new THREE.Vector3(0, 2.4, 5.2), 'MAKER', '#f5d76e', 'SEARCHQUIK · GRIDPORT', 'Products & plugins with my name on them.'),
  ];

  return { root, dust, spots, waterDeep: '#214f63', waterShallow: '#4a8a96' };
}

/* ---------- Factory ---------- */

export function createChamber(renderer, labels, conf) {
  const { id, skyTop, horizon, fog, accent } = conf;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(fog, id === 'mumbai' ? 0.038 : 0.042);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  camera.position.set(0, 8, 18);

  scene.add(new THREE.HemisphereLight(skyTop, conf.ground, id === 'mumbai' ? 0.85 : 1.15));
  const sun = new THREE.DirectionalLight(id === 'mumbai' ? '#ffb08a' : '#fff1dd', id === 'mumbai' ? 1.35 : 1.9);
  sun.position.set(id === 'mumbai' ? -6 : 8, 14, 6);
  sun.castShadow = true;
  scene.add(sun);
  if (id === 'mumbai') {
    const fill = new THREE.DirectionalLight('#4060a0', 0.55);
    fill.position.set(10, 8, -4);
    scene.add(fill);
  }

  scene.add(makeSky(skyTop, horizon, fog));

  const built =
    id === 'pune' ? buildPune(scene, conf, labels) : id === 'mumbai' ? buildMumbai(scene, conf, labels) : buildHyderabad(scene, conf, labels);

  const waterMat = makeWater(built.waterDeep, built.waterShallow);
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.6, 11.2, 128, 4), waterMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  scene.add(ring);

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
      const az = -0.55 + local * 1.9;
      const dist = 17 - local * 4.5;
      const elev = id === 'mumbai' ? 6.5 + local * 2.2 : 7.2 + local * 2;
      camera.position.set(Math.cos(az) * dist, elev, Math.sin(az) * dist);
      camera.lookAt(0, id === 'hyderabad' ? 2.2 : 1.6, 0);
      built.root.rotation.y = t * (id === 'mumbai' ? 0.045 : 0.028);
      if (built.graph) built.graph.rotation.y = -t * 0.35;
      if (built.nodeMeshes) {
        built.nodeMeshes.forEach((m, i) => {
          m.position.y = Math.sin(t * 1.6 + i * 1.3) * 0.12 + (i === 0 ? 0.6 : i < 3 ? 0 : i === 3 ? -0.4 : 1.1);
        });
      }
      if (built.mist) {
        const arr = built.mist.geometry.attributes.position.array;
        for (let i = 1; i < arr.length; i += 3) arr[i] -= dt * (0.4 + (i % 5) * 0.05);
        for (let i = 1; i < arr.length; i += 3) if (arr[i] < 0.2) arr[i] = 6;
        built.mist.geometry.attributes.position.needsUpdate = true;
      }
      if (built.dust) {
        built.dust.rotation.y = t * 0.08;
      }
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
    line: 'VIIT Mechanical. Monsoon studios. Fort light on red earth.',
    skyTop: '#6e7c86',
    horizon: '#c5d0cb',
    fog: '#a9b5b0',
    accent: '#c45c3a',
    ground: '#6a8a4a',
  },
  mumbai: {
    id: 'mumbai',
    title: 'Mumbai',
    place: 'Mumbai',
    line: 'Tiny Command glowing in the tide. Forms · Workflows · Tables.',
    skyTop: '#1a2a4a',
    horizon: '#f2a57d',
    fog: '#2a3048',
    accent: '#ff8f6b',
    ground: '#3a3a42',
  },
  hyderabad: {
    id: 'hyderabad',
    title: 'Hyderabad',
    place: 'Hyderabad',
    line: 'Seismic plaza. Design system cards. SearchQuik on the maker dock.',
    skyTop: '#6886b8',
    horizon: '#ffd08c',
    fog: '#e8cfa6',
    accent: '#e0a24a',
    ground: '#c4b49a',
  },
};
