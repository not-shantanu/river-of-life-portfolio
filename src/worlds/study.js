import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CHAPTERS } from '../river/story.js';

// One shared study, reached from every chapter. Metres; the desk stands against the back wall (z = -2.5),
// the window is in the left wall (x = -3) and the camera looks towards -z.

const DESK_TOP = 0.76;
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const MONO = 'Menlo, "SF Mono", Consolas, monospace';

function canvasTexture(renderer, w, h, draw, { repeat = null, srgb = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(...repeat);
  }
  return tex;
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/* ---------- Textures ---------- */

function plankTexture(renderer) {
  return canvasTexture(
    renderer,
    1024,
    1024,
    (c, w, h) => {
      const rnd = seeded(11);
      const rows = 8;
      const ph = h / rows;
      for (let r = 0; r < rows; r++) {
        let x = -rnd() * 400;
        while (x < w) {
          const len = 380 + rnd() * 320;
          const l = 46 + rnd() * 10;
          c.fillStyle = `hsl(${26 + rnd() * 6}, ${38 + rnd() * 10}%, ${l}%)`;
          c.fillRect(x, r * ph, len, ph);
          c.globalAlpha = 0.14;
          for (let g = 0; g < 26; g++) {
            c.strokeStyle = rnd() > 0.5 ? '#3d2414' : '#c79a6a';
            c.lineWidth = 0.6 + rnd() * 1.6;
            const y = r * ph + rnd() * ph;
            c.beginPath();
            c.moveTo(x, y);
            c.bezierCurveTo(x + len * 0.3, y + (rnd() - 0.5) * 10, x + len * 0.7, y + (rnd() - 0.5) * 10, x + len, y);
            c.stroke();
          }
          c.globalAlpha = 1;
          c.fillStyle = 'rgba(30,16,8,0.55)';
          c.fillRect(x, r * ph, 2, ph);
          x += len;
        }
        c.fillStyle = 'rgba(30,16,8,0.45)';
        c.fillRect(0, r * ph, w, 2);
      }
    },
    { repeat: [2.4, 2.4] },
  );
}

function walnutTexture(renderer) {
  return canvasTexture(renderer, 1024, 512, (c, w, h) => {
    const rnd = seeded(4);
    c.fillStyle = '#7a4f31';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) {
      c.strokeStyle = rnd() > 0.5 ? 'rgba(52,30,16,0.35)' : 'rgba(170,118,76,0.25)';
      c.lineWidth = 0.5 + rnd() * 2.2;
      const y = rnd() * h;
      c.beginPath();
      c.moveTo(0, y);
      for (let x = 0; x <= w; x += 64) c.lineTo(x, y + Math.sin(x * 0.004 + i) * 9 + (rnd() - 0.5) * 3);
      c.stroke();
    }
  });
}

function noiseTexture(renderer, base, spread, seed, size = 256) {
  return canvasTexture(
    renderer,
    size,
    size,
    (c, w, h) => {
      const rnd = seeded(seed);
      const img = c.createImageData(w, h);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (rnd() - 0.5) * spread;
        img.data[i] = base[0] + n;
        img.data[i + 1] = base[1] + n;
        img.data[i + 2] = base[2] + n;
        img.data[i + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    },
    { repeat: [3, 3] },
  );
}

function screenTexture(renderer) {
  return canvasTexture(renderer, 1024, 640, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#1d2230');
    g.addColorStop(1, '#2b2235');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.fillRect(0, 0, w, 34);
    ['#ff6159', '#ffbd2e', '#28c941'].forEach((col, i) => {
      c.fillStyle = col;
      c.beginPath();
      c.arc(26 + i * 22, 17, 7, 0, Math.PI * 2);
      c.fill();
    });
    c.fillStyle = '#f4f1ea';
    c.font = `800 64px ${SANS}`;
    c.fillText('SHANTANU', 60, 140);
    c.font = `400 22px ${MONO}`;
    c.fillStyle = 'rgba(244,241,234,0.7)';
    c.fillText('PRODUCT DESIGNER II · SEISMIC', 62, 182);
    const tiles = ['#f0b68a', '#9ad0c2', '#ff8f6b', '#ffd27a', '#7ec8e3', '#b9a6ff'];
    tiles.forEach((col, i) => {
      const x = 60 + (i % 3) * 305;
      const y = 236 + Math.floor(i / 3) * 190;
      c.fillStyle = col;
      c.globalAlpha = 0.9;
      c.fillRect(x, y, 285, 170);
      c.globalAlpha = 1;
      c.fillStyle = 'rgba(20,20,30,0.55)';
      c.fillRect(x, y + 128, 285, 42);
    });
  });
}

function keyboardTexture(renderer) {
  return canvasTexture(renderer, 1160, 400, (c, w, h) => {
    c.fillStyle = '#b9bcc0';
    c.fillRect(0, 0, w, h);
    const rows = [14, 14, 13, 12, 10];
    const pitch = w / 14.6;
    rows.forEach((n, r) => {
      const keyW = (w - 20) / n - 8;
      for (let k = 0; k < n; k++) {
        c.fillStyle = '#26272a';
        c.fillRect(10 + k * (keyW + 8) + 4, 10 + r * (pitch * 0.98) * 0.98, keyW, pitch * 0.82);
      }
    });
  });
}

function sketchTexture(renderer) {
  return canvasTexture(renderer, 1024, 680, (c, w, h) => {
    c.fillStyle = '#f6f1e6';
    c.fillRect(0, 0, w, h);
    const crease = c.createLinearGradient(w / 2 - 60, 0, w / 2 + 60, 0);
    crease.addColorStop(0, 'rgba(0,0,0,0)');
    crease.addColorStop(0.5, 'rgba(70,55,40,0.28)');
    crease.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = crease;
    c.fillRect(w / 2 - 60, 0, 120, h);
    c.strokeStyle = 'rgba(60,60,70,0.75)';
    c.lineWidth = 2;
    c.strokeRect(70, 80, 360, 220);
    c.strokeRect(70, 330, 170, 260);
    c.strokeRect(260, 330, 170, 120);
    c.beginPath();
    c.arc(250, 190, 60, 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < 9; i++) {
      c.beginPath();
      c.moveTo(580, 110 + i * 52);
      c.lineTo(580 + 220 + ((i * 37) % 120), 110 + i * 52);
      c.stroke();
    }
    c.fillStyle = 'rgba(184,90,66,0.85)';
    c.font = `600 34px ${SANS}`;
    c.fillText('ideas →', 580, 620);
  });
}

function resumeTexture(renderer) {
  return canvasTexture(renderer, 600, 840, (c, w, h) => {
    c.fillStyle = '#fbfaf6';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#22262a';
    c.font = `800 40px ${SANS}`;
    c.fillText('SHANTANU', 50, 90);
    c.fillText('KHORASKAR', 50, 136);
    c.font = `400 17px ${MONO}`;
    c.fillStyle = '#b85a42';
    c.fillText('PRODUCT DESIGNER II', 52, 172);
    const rnd = seeded(8);
    let y = 230;
    for (let s = 0; s < 4; s++) {
      c.fillStyle = '#22262a';
      c.fillRect(50, y, 150, 12);
      y += 32;
      for (let l = 0; l < 4; l++) {
        c.fillStyle = 'rgba(34,38,42,0.32)';
        c.fillRect(50, y, 300 + rnd() * 200, 7);
        y += 20;
      }
      y += 28;
    }
  });
}

function rugTexture(renderer) {
  return canvasTexture(renderer, 1024, 700, (c, w, h) => {
    c.fillStyle = '#8f3b2c';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#e7c48a';
    c.lineWidth = 14;
    c.strokeRect(40, 40, w - 80, h - 80);
    c.strokeStyle = '#2f3d4f';
    c.lineWidth = 26;
    c.strokeRect(80, 80, w - 160, h - 160);
    c.fillStyle = '#e7c48a';
    for (let i = 0; i < 5; i++) {
      c.save();
      c.translate(w / 2, h / 2);
      c.rotate(Math.PI / 4);
      const s = 220 - i * 42;
      c.globalAlpha = i % 2 ? 0.9 : 0.35;
      c.fillStyle = i % 2 ? '#e7c48a' : '#2f3d4f';
      c.fillRect(-s / 2, -s / 2, s, s);
      c.restore();
    }
    c.globalAlpha = 0.08;
    const rnd = seeded(3);
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = rnd() > 0.5 ? '#000' : '#fff';
      c.fillRect(rnd() * w, rnd() * h, 2, 2);
    }
  });
}

function skyTexture(renderer) {
  return canvasTexture(renderer, 256, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#9cc4e4');
    g.addColorStop(0.6, '#f3dcc0');
    g.addColorStop(1, '#f6c58e');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(120,140,110,0.6)';
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x += 16) c.lineTo(x, h * 0.78 - Math.sin(x * 0.03) * 14 - Math.sin(x * 0.11) * 6);
    c.lineTo(w, h);
    c.fill();
  });
}

function cardTexture(renderer, ch, color) {
  return canvasTexture(renderer, 320, 400, (c, w, h) => {
    c.fillStyle = '#fbf7ee';
    c.fillRect(0, 0, w, h);
    c.fillStyle = color;
    c.fillRect(0, 0, w, 150);
    c.fillStyle = '#22262a';
    c.font = `400 22px ${MONO}`;
    c.fillText(`CHAPTER ${ch.numeral}`, 22, 196);
    c.font = `800 46px ${SANS}`;
    c.fillText(ch.title.toUpperCase(), 22, 250);
    c.fillStyle = 'rgba(34,38,42,0.35)';
    for (let l = 0; l < 4; l++) c.fillRect(22, 290 + l * 22, 180 + ((l * 53) % 90), 7);
  });
}

function artTexture(renderer) {
  return canvasTexture(renderer, 512, 700, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#f2d4b0');
    g.addColorStop(1, '#d9a07a');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff4dc';
    c.beginPath();
    c.arc(w * 0.62, h * 0.32, 70, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#7ea3a1';
    c.beginPath();
    c.moveTo(0, h * 0.62);
    c.bezierCurveTo(w * 0.3, h * 0.52, w * 0.6, h * 0.7, w, h * 0.58);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.fill();
    c.fillStyle = '#4f7f8f';
    c.beginPath();
    c.moveTo(w * 0.35, h);
    c.bezierCurveTo(w * 0.45, h * 0.82, w * 0.55, h * 0.74, w * 0.5, h * 0.64);
    c.bezierCurveTo(w * 0.6, h * 0.74, w * 0.75, h * 0.86, w * 0.8, h);
    c.fill();
  });
}

/* ---------- Geometry helpers ---------- */

function rbox(w, h, d, mat, r = 0.01) {
  const radius = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, radius), mat);
}

function box(w, h, d, mat) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
}

function at(mesh, x, y, z, parent) {
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

const up = new THREE.Vector3(0, 1, 0);
function rod(a, b, radius, mat, parent) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), 16), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(up, dir.normalize());
  parent.add(m);
  return m;
}

function lathe(points, mat, segments = 48) {
  return new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments), mat);
}

/* ---------- Factory ---------- */

export function createStudy(renderer, labels) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2a2420');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 40);

  /* Materials */
  const plaster = new THREE.MeshStandardMaterial({ color: '#efe5d4', roughness: 0.96, map: noiseTexture(renderer, [238, 230, 214], 10, 1) });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: '#f4eee4', roughness: 0.98 });
  const floorMat = new THREE.MeshStandardMaterial({ map: plankTexture(renderer), roughness: 0.62 });
  const walnut = new THREE.MeshStandardMaterial({ map: walnutTexture(renderer), roughness: 0.48 });
  const trim = new THREE.MeshStandardMaterial({ color: '#f7f3ea', roughness: 0.55 });
  const blackMetal = new THREE.MeshStandardMaterial({ color: '#1d1d1f', roughness: 0.42, metalness: 0.6 });
  const alu = new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.32, metalness: 0.85 });
  const paper = new THREE.MeshStandardMaterial({ color: '#f6f1e6', roughness: 0.92 });
  const fabric = new THREE.MeshStandardMaterial({ color: '#4c5b55', roughness: 0.95 });
  const ceramic = new THREE.MeshStandardMaterial({ color: '#efe9de', roughness: 0.35 });
  const terracotta = new THREE.MeshStandardMaterial({ color: '#b5643f', roughness: 0.85 });
  const leaf = new THREE.MeshStandardMaterial({ color: '#3f6b35', roughness: 0.7, side: THREE.DoubleSide });
  const brass = new THREE.MeshStandardMaterial({ color: '#c9a25a', roughness: 0.3, metalness: 0.9 });
  const pinRed = new THREE.MeshStandardMaterial({ color: '#c8402f', roughness: 0.4 });

  /* ---------- Room shell ---------- */
  const room = new THREE.Group();
  scene.add(room);
  const floor = at(box(6.3, 0.1, 5.7, floorMat), 0, -0.05, 0.25, room);
  floor.geometry.attributes.uv.array.forEach((v, i, a) => (a[i] = v * 2.2));
  at(box(6.3, 0.12, 5.7, ceilingMat), 0, 3.06, 0.25, room);
  at(box(6.3, 3.0, 0.12, plaster), 0, 1.5, -2.56, room);
  at(box(0.12, 3.0, 5.7, plaster), 3.06, 1.5, 0.25, room);
  // Left wall around a window opening at z -1.9..-0.5, y 0.95..2.35.
  at(box(0.12, 3.0, 0.6, plaster), -3.06, 1.5, -2.2, room);
  at(box(0.12, 3.0, 3.5, plaster), -3.06, 1.5, 1.25, room);
  at(box(0.12, 0.95, 1.4, plaster), -3.06, 0.475, -1.2, room);
  at(box(0.12, 0.65, 1.4, plaster), -3.06, 2.675, -1.2, room);
  // Window frame, mullions and sill.
  at(box(0.14, 0.05, 1.46, trim), -3.0, 0.95, -1.2, room);
  at(box(0.14, 0.05, 1.46, trim), -3.0, 2.35, -1.2, room);
  at(box(0.14, 1.44, 0.05, trim), -3.0, 1.65, -1.9, room);
  at(box(0.14, 1.44, 0.05, trim), -3.0, 1.65, -0.5, room);
  at(box(0.06, 1.4, 0.035, trim), -3.03, 1.65, -1.2, room);
  at(box(0.06, 0.035, 1.4, trim), -3.03, 1.65, -1.2, room);
  at(rbox(0.26, 0.04, 1.6, trim, 0.01), -2.9, 0.93, -1.2, room);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 3.4), new THREE.MeshBasicMaterial({ map: skyTexture(renderer), color: new THREE.Color(2.4, 2.4, 2.4) }));
  sky.rotation.y = Math.PI / 2;
  sky.position.set(-4.2, 1.65, -1.2);
  sky.userData.noShadow = true;
  scene.add(sky);
  // Skirting.
  at(box(6.0, 0.1, 0.02, trim), 0, 0.05, -2.49, room);
  at(box(0.02, 0.1, 5.4, trim), 2.99, 0.05, 0.25, room);

  const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), new THREE.MeshStandardMaterial({ map: rugTexture(renderer), roughness: 1 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0.2, 0.004, -1.15);
  room.add(rug);

  /* ---------- Desk and chair ---------- */
  const desk = new THREE.Group();
  scene.add(desk);
  at(rbox(1.5, 0.04, 0.75, walnut, 0.008), 0, DESK_TOP - 0.02, -2.1, desk);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(rbox(0.045, DESK_TOP - 0.04, 0.045, blackMetal, 0.01), sx * 0.7, (DESK_TOP - 0.04) / 2, -2.1 + sz * 0.33, desk);
  at(rbox(0.42, 0.56, 0.6, walnut, 0.01), 0.42, 0.44, -2.12, desk);
  for (const y of [0.58, 0.32]) at(rbox(0.18, 0.016, 0.016, brass, 0.006), 0.42, y, -1.81, desk);
  at(box(0.4, 0.004, 0.003, blackMetal), 0.42, 0.45, -1.818, desk);

  const chair = new THREE.Group();
  chair.position.set(0.95, 0, -1.2);
  chair.rotation.y = -0.65;
  scene.add(chair);
  at(rbox(0.46, 0.06, 0.46, fabric, 0.025), 0, 0.47, 0, chair);
  at(rbox(0.44, 0.48, 0.05, fabric, 0.025), 0, 0.78, 0.22, chair);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.45, 12), blackMetal), sx * 0.19, 0.225, sz * 0.19, chair);

  /* ---------- Things on the desk ---------- */
  const hotspots = [];
  function hotspot(id, label, object, focus) {
    scene.add(object);
    hotspots.push({ id, label, object, focus, scale: 1 });
  }

  // Laptop with an open lid.
  const laptop = new THREE.Group();
  laptop.position.set(-0.08, DESK_TOP, -2.1);
  laptop.rotation.y = 0.1;
  at(rbox(0.34, 0.016, 0.235, alu, 0.006), 0, 0.008, 0, laptop);
  const keys = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.1), new THREE.MeshStandardMaterial({ map: keyboardTexture(renderer), roughness: 0.6 }));
  keys.rotation.x = -Math.PI / 2;
  keys.position.set(0, 0.0162, -0.035);
  laptop.add(keys);
  at(box(0.1, 0.001, 0.062, new THREE.MeshStandardMaterial({ color: '#b5b8bc', roughness: 0.3, metalness: 0.6 })), 0, 0.0162, 0.07, laptop);
  const lid = new THREE.Group();
  lid.position.set(0, 0.016, -0.1175);
  lid.rotation.x = -0.3;
  laptop.add(lid);
  at(rbox(0.34, 0.225, 0.007, alu, 0.003), 0, 0.1125, -0.0035, lid);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.318, 0.198), new THREE.MeshBasicMaterial({ map: screenTexture(renderer), color: new THREE.Color(0.86, 0.86, 0.86) }));
  screen.position.set(0, 0.114, 0.0005);
  screen.userData.noShadow = true;
  lid.add(screen);
  hotspot('laptop', 'LAPTOP', laptop, { pos: [-0.04, 1.12, -1.42], look: [-0.07, 0.88, -2.16] });

  // Open sketchbook with a pencil.
  const sketchbook = new THREE.Group();
  sketchbook.position.set(0.38, DESK_TOP, -1.94);
  sketchbook.rotation.y = -0.22;
  at(rbox(0.44, 0.012, 0.3, new THREE.MeshStandardMaterial({ color: '#2d3a4a', roughness: 0.8 }), 0.004), 0, 0.006, 0, sketchbook);
  const pages = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), new THREE.MeshStandardMaterial({ map: sketchTexture(renderer), roughness: 0.9 }));
  pages.rotation.x = -Math.PI / 2;
  pages.position.y = 0.0125;
  sketchbook.add(pages);
  const pencil = new THREE.Group();
  pencil.position.set(0.06, 0.018, 0.05);
  pencil.rotation.set(0, 0.5, Math.PI / 2);
  sketchbook.add(pencil);
  pencil.add(new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.16, 6), new THREE.MeshStandardMaterial({ color: '#e8b53c', roughness: 0.5 })));
  at(new THREE.Mesh(new THREE.ConeGeometry(0.0055, 0.02, 12), new THREE.MeshStandardMaterial({ color: '#e3c9a0', roughness: 0.8 })), 0, 0.09, 0, pencil);
  hotspot('sketchbook', 'SKETCHBOOK', sketchbook, { pos: [0.4, 1.22, -1.62], look: [0.38, 0.77, -1.96] });

  // Résumé sheets.
  const resume = new THREE.Group();
  resume.position.set(-0.4, DESK_TOP, -1.86);
  resume.rotation.y = 0.12;
  const sheet = new THREE.MeshStandardMaterial({ map: resumeTexture(renderer), roughness: 0.9 });
  [0, 1].forEach((i) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.24), i ? sheet : paper);
    s.rotation.set(-Math.PI / 2, 0, i ? 0 : 0.06);
    s.position.y = 0.0012 + i * 0.0012;
    resume.add(s);
  });
  hotspot('resume', 'RÉSUMÉ', resume, { pos: [-0.38, 1.18, -1.6], look: [-0.4, 0.77, -1.87] });

  // Phone lying face up.
  const phone = new THREE.Group();
  phone.position.set(0.1, DESK_TOP, -1.82);
  phone.rotation.y = -0.35;
  at(rbox(0.074, 0.008, 0.152, blackMetal, 0.003), 0, 0.004, 0, phone);
  const phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.142), new THREE.MeshStandardMaterial({ color: '#0e1014', roughness: 0.08, metalness: 0.2 }));
  phoneScreen.rotation.x = -Math.PI / 2;
  phoneScreen.position.y = 0.0082;
  phone.add(phoneScreen);
  hotspot('phone', 'PHONE', phone, { pos: [0.12, 1.08, -1.58], look: [0.1, 0.77, -1.83] });

  // Stack of books.
  const books = new THREE.Group();
  books.position.set(-0.56, DESK_TOP, -2.02);
  [
    ['#9e4a35', 0.25, 0.04, 0.18, 0.05],
    ['#2f5a5c', 0.23, 0.032, 0.17, -0.09],
    ['#d0a043', 0.21, 0.028, 0.15, 0.16],
  ].reduce((y, [col, w, h, d, rot]) => {
    const b = new THREE.Group();
    b.position.y = y + h / 2;
    b.rotation.y = rot;
    at(rbox(w, h, d, new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 }), 0.004), 0, 0, 0, b);
    at(box(w - 0.012, h - 0.008, d - 0.008, paper), 0.005, 0, 0, b);
    books.add(b);
    return y + h;
  }, 0);
  hotspot('books', 'BOOKS', books, { pos: [-0.52, 1.12, -1.7], look: [-0.56, 0.8, -2.03] });

  // Desk lamp: weighted base, two-part arm, cone shade with a warm spot.
  const lamp = new THREE.Group();
  lamp.position.set(-0.6, DESK_TOP, -2.3);
  at(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.022, 40), blackMetal), 0, 0.011, 0, lamp);
  const joint = new THREE.Vector3(0.04, 0.38, 0.03);
  const head = new THREE.Vector3(0.22, 0.47, 0.16);
  rod(new THREE.Vector3(0, 0.02, 0), joint, 0.007, blackMetal, lamp);
  rod(joint, head, 0.007, blackMetal, lamp);
  at(new THREE.Mesh(new THREE.SphereGeometry(0.013, 16, 12), brass), joint.x, joint.y, joint.z, lamp);
  const aimLocal = new THREE.Vector3(0.45, 0, 0.3);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.11, 40, 1, true), new THREE.MeshStandardMaterial({ color: '#1d1d1f', roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide }));
  shade.position.copy(head);
  shade.quaternion.setFromUnitVectors(up, new THREE.Vector3().subVectors(head, aimLocal).normalize());
  lamp.add(shade);
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff2d6', emissive: '#ffd39a', emissiveIntensity: 6 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 20, 14), bulbMat);
  bulb.position.copy(head).lerp(aimLocal, 0.08);
  bulb.userData.noShadow = true;
  lamp.add(bulb);
  const lampLight = new THREE.SpotLight('#ffc98a', 2.2, 3, 0.8, 0.65, 2);
  lampLight.position.copy(bulb.position);
  lampLight.target.position.copy(aimLocal);
  lamp.add(lampLight, lampLight.target);
  hotspot('lamp', 'LAMP', lamp, null);

  // Mug of coffee and a pencil cup.
  const mug = new THREE.Group();
  mug.position.set(0.64, DESK_TOP, -2.26);
  mug.add(lathe([[0, 0], [0.037, 0], [0.04, 0.004], [0.04, 0.095], [0.036, 0.095], [0.034, 0.012], [0, 0.012]], ceramic));
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.0345, 32), new THREE.MeshStandardMaterial({ color: '#3a2216', roughness: 0.2 }));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.075;
  mug.add(coffee);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 12, 24, Math.PI), ceramic);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.04, 0.05, 0);
  mug.add(handle);
  hotspot('mug', 'MUG', mug, { pos: [0.6, 1.02, -1.98], look: [0.64, 0.8, -2.26] });

  const cup = new THREE.Group();
  cup.position.set(0.44, DESK_TOP, -2.36);
  scene.add(cup);
  cup.add(lathe([[0, 0], [0.034, 0], [0.034, 0.1], [0.031, 0.1], [0.031, 0.006], [0, 0.006]], terracotta));
  ['#e8b53c', '#2f5a5c', '#c8402f', '#22262a'].forEach((col, i) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.17, 6), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }));
    p.position.set(Math.cos(i * 1.7) * 0.012, 0.1, Math.sin(i * 1.7) * 0.012);
    p.rotation.set(Math.sin(i * 2.1) * 0.22, 0, Math.cos(i * 2.1) * 0.22);
    cup.add(p);
  });

  /* ---------- Walls: corkboard, shelf, print, plant ---------- */
  const board = new THREE.Group();
  board.position.set(0.15, 1.45, -2.49);
  at(rbox(1.04, 0.66, 0.03, walnut, 0.006), 0, 0, 0.015, board);
  const cork = new THREE.Mesh(new THREE.PlaneGeometry(0.97, 0.59), new THREE.MeshStandardMaterial({ map: noiseTexture(renderer, [176, 132, 92], 60, 7, 128), roughness: 1 }));
  cork.position.z = 0.031;
  board.add(cork);
  const cardColors = { childhood: '#f0b68a', pune: '#9ad0c2', mumbai: '#ff8f6b', hyderabad: '#ffd27a' };
  const cards = {};
  CHAPTERS.filter((ch) => cardColors[ch.id]).forEach((ch, i) => {
    const map = cardTexture(renderer, ch, cardColors[ch.id]);
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.85, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0 });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.2), mat);
    card.position.set(-0.36 + i * 0.24, 0.06 - (i % 2) * 0.08, 0.034 + i * 0.0004);
    card.rotation.z = [0.05, -0.04, 0.03, -0.06][i];
    card.userData.noShadow = true;
    board.add(card);
    at(new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 8), pinRed), card.position.x, card.position.y + 0.085, 0.04, board);
    cards[ch.id] = { card, mat };
  });
  hotspot('board', 'CORKBOARD', board, { pos: [0.15, 1.42, -1.45], look: [0.15, 1.43, -2.48] });

  const shelf = new THREE.Group();
  shelf.position.set(-1.35, 1.62, -2.39);
  scene.add(shelf);
  at(rbox(0.9, 0.03, 0.22, walnut, 0.006), 0, 0, 0, shelf);
  const shelfRnd = seeded(21);
  let sx = -0.4;
  ['#9e4a35', '#2f5a5c', '#d0a043', '#4c5b55', '#efe5d4', '#8a5a8c', '#2d3a4a', '#b5643f'].forEach((col) => {
    const w = 0.025 + shelfRnd() * 0.02;
    const h = 0.17 + shelfRnd() * 0.07;
    at(rbox(w, h, 0.15, new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 }), 0.003), sx + w / 2, 0.015 + h / 2, 0, shelf);
    sx += w + 0.004;
  });
  const trophy = new THREE.Group();
  trophy.position.set(0.28, 0.015, 0);
  shelf.add(trophy);
  trophy.add(lathe([[0, 0], [0.04, 0], [0.04, 0.02], [0.012, 0.03], [0.01, 0.09], [0.045, 0.12], [0.05, 0.17], [0, 0.15]], brass, 32));

  const print = new THREE.Group();
  print.position.set(2.99, 1.6, -0.9);
  print.rotation.y = -Math.PI / 2;
  scene.add(print);
  at(rbox(0.56, 0.74, 0.03, blackMetal, 0.004), 0, 0, 0, print);
  at(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.68), new THREE.MeshStandardMaterial({ map: artTexture(renderer), roughness: 0.8 })), 0, 0, 0.016, print);

  const plant = new THREE.Group();
  plant.position.set(1.3, 0, -2.2);
  scene.add(plant);
  plant.add(lathe([[0, 0], [0.12, 0], [0.15, 0.32], [0.14, 0.32], [0.12, 0.3], [0, 0.3]], terracotta));
  const plantRnd = seeded(5);
  for (let i = 0; i < 9; i++) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.55 + plantRnd() * 0.3, 4, 1), leaf);
    blade.scale.z = 0.25;
    const a = (i / 9) * Math.PI * 2;
    blade.position.set(Math.cos(a) * 0.05, 0.55, Math.sin(a) * 0.05);
    blade.rotation.set(Math.sin(a) * 0.25, a, -Math.cos(a) * 0.25);
    plant.add(blade);
  }

  /* ---------- Light: sun through the window, warm lamp, soft room fill ---------- */
  scene.add(new THREE.HemisphereLight('#fff1dc', '#8a6f55', 0.45));
  const sun = new THREE.DirectionalLight('#ffd6a0', 5.5);
  sun.position.set(-7.5, 3.4, 0.4);
  sun.target.position.set(0, 0.8, -1.8);
  scene.add(sun, sun.target);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 16 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.02;
  lampLight.castShadow = true;
  lampLight.shadow.mapSize.set(1024, 1024);
  lampLight.shadow.bias = -0.0004;
  lampLight.shadow.camera.near = 0.02;
  // Nothing in the room moves, so both shadow maps are drawn once and reused.
  for (const l of [sun, lampLight]) {
    l.shadow.autoUpdate = false;
    l.shadow.needsUpdate = true;
  }
  scene.traverse((o) => {
    if (!o.isMesh || o.userData.noShadow) return;
    o.castShadow = true;
    o.receiveShadow = true;
  });

  /* ---------- Hotspot labels ---------- */
  for (const h of hotspots) {
    const box3 = new THREE.Box3().setFromObject(h.object);
    h.anchor = box3.getCenter(new THREE.Vector3()).setY(box3.max.y + 0.03);
    h.tag = labels.add({
      world: 'study',
      className: 'label-hot',
      anchor: h.anchor,
      html: `<span class="dot"></span><span class="tag mono">${h.label}</span>`,
    });
  }

  /* ---------- Camera ---------- */
  const OVERVIEW = /* framed for the corner of the desk */ { pos: new THREE.Vector3(-0.05, 1.52, 0.35), look: new THREE.Vector3(-0.42, 1.02, -2.2), fov: 42 };
  const START = { pos: new THREE.Vector3(0.7, 1.75, 2.6), look: new THREE.Vector3(0, 1.15, -2.2), fov: 72 };
  const goalPos = new THREE.Vector3();
  const goalLook = new THREE.Vector3();
  const look = new THREE.Vector3();
  const sway = new THREE.Vector3();
  let goalFov = OVERVIEW.fov;
  let rate = 3;
  let focused = null;
  let hovered = null;
  let lampOn = true;
  const raycaster = new THREE.Raycaster();
  const roots = hotspots.map((h) => h.object);

  function hotspotFor(object) {
    for (let o = object; o; o = o.parent) {
      const h = hotspots.find((x) => x.object === o);
      if (h) return h;
    }
    return null;
  }

  function setLamp(on) {
    lampOn = on;
    lampLight.visible = on;
    bulbMat.emissiveIntensity = on ? 6 : 0;
  }

  function reset() {
    camera.position.copy(START.pos);
    look.copy(START.look);
    camera.fov = START.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(look);
    focused = null;
    rate = 1.15;
  }
  reset();

  return {
    name: 'study',
    tone: 0,
    scene,
    camera,
    playIntro(ch) {
      reset();
      Object.entries(cards).forEach(([id, { card, mat }]) => {
        const on = ch?.id === id;
        mat.emissiveIntensity = on ? 0.35 : 0;
        card.scale.setScalar(on ? 1.15 : 1);
      });
    },
    resize(w, h) {
      camera.aspect = w / h;
      // Make room for the chapter sheet: beside the desk on wide screens, below it on tall ones.
      if (w / h > 1) camera.setViewOffset(w, h, w * 0.17, 0, w, h);
      else camera.setViewOffset(w, h, 0, h * 0.24, w, h);
      camera.updateProjectionMatrix();
    },
    /** Click on the canvas: toggles the lamp, focuses an object, or steps back to the desk. */
    click() {
      if (hovered?.id === 'lamp') setLamp(!lampOn);
      else if (hovered && hovered !== focused && hovered.focus) {
        focused = hovered;
        rate = 2.4;
      } else if (focused) {
        focused = null;
        rate = 2.4;
      }
    },
    /** Steps back out of a focused object; returns false when already at the desk overview. */
    back() {
      if (!focused) return false;
      focused = null;
      rate = 2.4;
      return true;
    },
    update(t, dt, local, pointer, interactive) {
      if (focused) {
        goalPos.fromArray(focused.focus.pos);
        goalLook.fromArray(focused.focus.look);
      } else {
        goalPos.copy(OVERVIEW.pos);
        goalLook.copy(OVERVIEW.look);
        if (interactive) goalPos.add(sway.set(pointer.x * 0.12, pointer.y * 0.06, 0));
      }
      goalFov = OVERVIEW.fov;
      const k = 1 - Math.exp(-dt * rate);
      camera.position.lerp(goalPos, k);
      look.lerp(goalLook, k);
      camera.lookAt(look);
      if (Math.abs(camera.fov - goalFov) > 0.01) {
        camera.fov += (goalFov - camera.fov) * k;
        camera.updateProjectionMatrix();
      }
      if (rate < 3 && camera.position.distanceToSquared(goalPos) < 0.01) rate = 3;

      hovered = null;
      if (interactive) {
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObjects(roots, true)[0];
        hovered = hit ? hotspotFor(hit.object) : null;
      }
      document.body.style.cursor = hovered ? 'pointer' : '';
      document.body.classList.toggle('study-focus', !!focused);
      for (const h of hotspots) {
        const target = h === hovered ? 1.04 : 1;
        h.scale += (target - h.scale) * (1 - Math.exp(-dt * 12));
        h.object.scale.setScalar(h.scale);
        h.tag.visible = interactive && (!focused || h === focused);
        h.tag.el.classList.toggle('hover', h === hovered || h === focused);
      }
      return {};
    },
  };
}
