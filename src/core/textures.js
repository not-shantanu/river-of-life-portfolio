import * as THREE from 'three';
import { fbm2, rng } from '../lib/jsnoise.js';

export function frostNormalMap(size = 256, strength = 2.4) {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      h[y * size + x] = fbm2(u * 8, v * 8, 5) + 0.35 * fbm2(u * 42 + 7, v * 42, 2);
    }
  }
  const data = new Uint8Array(size * size * 4);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let nx = (at(x - 1, y) - at(x + 1, y)) * strength;
      let ny = (at(x, y - 1) - at(x, y + 1)) * strength;
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l;
      ny /= l;
      nz /= l;
      const i = (y * size + x) * 4;
      data[i] = (nx * 0.5 + 0.5) * 255;
      data[i + 1] = (ny * 0.5 + 0.5) * 255;
      data[i + 2] = (nz * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// Draws every mark at 9 offsets so the texture tiles without seams.
function tiled(g, size, draw) {
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      g.save();
      g.translate(ox * size, oy * size);
      draw();
      g.restore();
    }
  }
}

export function iceSurfaceTexture(renderer, size = 1024) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = rng(7);
  g.fillStyle = '#8eaeb9';
  g.fillRect(0, 0, size, size);

  for (let i = 0; i < 70; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = 60 + r() * 200;
    const dark = r() > 0.35;
    tiled(g, size, () => {
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, dark ? 'rgba(48, 84, 100, 0.28)' : 'rgba(225, 238, 243, 0.2)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    });
  }

  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let i = 0; i < 80; i++) {
    let x = r() * size;
    let y = r() * size;
    let a = r() * Math.PI * 2;
    const pts = [[x, y]];
    const segs = 6 + Math.floor(r() * 12);
    for (let s = 0; s < segs; s++) {
      a += (r() - 0.5) * 0.9;
      const step = 12 + r() * 40;
      x += Math.cos(a) * step;
      y += Math.sin(a) * step;
      pts.push([x, y]);
    }
    const alpha = 0.08 + r() * 0.3;
    const width = 0.4 + r() * 1.3;
    tiled(g, size, () => {
      g.strokeStyle = `rgba(255,255,255,${alpha})`;
      g.lineWidth = width;
      g.beginPath();
      pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py)));
      g.stroke();
    });
  }

  for (let i = 0; i < 700; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = 0.4 + r() * 1.6;
    g.strokeStyle = `rgba(255,255,255,${0.06 + r() * 0.14})`;
    g.lineWidth = 0.7;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

export function frostHaloTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = rng(3);
  const grad = g.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.45, 'rgba(240,246,250,0.55)');
  grad.addColorStop(1, 'rgba(240,246,250,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    const a = r() * Math.PI * 2;
    const d = size * (0.2 + r() * 0.28);
    g.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.35})`;
    g.beginPath();
    g.arc(size / 2 + Math.cos(a) * d, size / 2 + Math.sin(a) * d, 1 + r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function notebookTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f3efe5';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#9fb6d3';
  g.lineWidth = 2;
  for (let y = 18; y < 256; y += 22) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(512, y);
    g.stroke();
  }
  g.strokeStyle = '#d98c8c';
  g.beginPath();
  g.moveTo(70, 0);
  g.lineTo(70, 256);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
