import * as THREE from 'three';

/** Procedural basalt / sandstone albedo + matching roughness map. */
export function makeStoneMaps({ color = '#5a5560', size = 1024, grit = 0.18 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const base = new THREE.Color(color);
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  // Mottling
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 4 + Math.random() * 28;
    const v = (Math.random() - 0.5) * grit;
    const c = base.clone().offsetHSL(0, 0, v);
    ctx.fillStyle = `rgba(${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0},${0.15 + Math.random() * 0.35})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + Math.random()), Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fine grain
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 18;
    img.data[i] = Math.min(255, Math.max(0, img.data[i] + n));
    img.data[i + 1] = Math.min(255, Math.max(0, img.data[i + 1] + n));
    img.data[i + 2] = Math.min(255, Math.max(0, img.data[i + 2] + n));
  }
  // Hairline cracks
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(20,18,24,0.18)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    let x = Math.random() * size;
    let y = Math.random() * size;
    ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += (Math.random() - 0.5) * 60;
      y += (Math.random() - 0.5) * 60;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  map.repeat.set(2.5, 2.5);

  // Roughness from luminance noise
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');
  rctx.drawImage(canvas, 0, 0);
  const rimg = rctx.getImageData(0, 0, size, size);
  for (let i = 0; i < rimg.data.length; i += 4) {
    const l = (rimg.data[i] + rimg.data[i + 1] + rimg.data[i + 2]) / 3;
    const v = Math.min(255, Math.max(80, 220 - l * 0.4 + Math.random() * 30));
    rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = v;
  }
  rctx.putImageData(rimg, 0, 0);
  const rough = new THREE.CanvasTexture(roughCanvas);
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  rough.repeat.copy(map.repeat);

  return { map, rough };
}
