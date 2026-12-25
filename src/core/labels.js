import * as THREE from 'three';

const v = new THREE.Vector3();

export function createLabels(root) {
  const items = [];

  const api = {
    onShow: null,
    add({ world, html, className = '', anchor, onShow }) {
      const el = document.createElement('div');
      el.className = `label ${className}`;
      el.innerHTML = html;
      root.appendChild(el);
      const item = { el, world, anchor, onShow, visible: false, shown: false };
      items.push(item);
      return item;
    },
    update(camera, width, height, world, enabled) {
      for (const it of items) {
        if (it.world !== world) {
          if (it.shown) {
            it.shown = false;
            it.el.classList.remove('on');
          }
          continue;
        }
        let show = enabled && it.visible;
        if (show) {
          v.copy(it.anchor).project(camera);
          show = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
          const room = width > height ? width * 0.65 : width;
          it.el.classList.toggle('flip', (v.x * 0.5 + 0.5) * width > room - 170);
          it.el.style.transform = `translate3d(${(v.x * 0.5 + 0.5) * width}px, ${(-v.y * 0.5 + 0.5) * height}px, 0)`;
        }
        if (show !== it.shown) {
          it.shown = show;
          it.el.classList.toggle('on', show);
          if (show) (it.onShow ?? api.onShow)?.(it.el);
        }
      }
    },
  };
  return api;
}
