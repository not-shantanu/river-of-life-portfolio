import './style.css';
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';
import { createLabels } from './core/labels.js';
import { createCompositor } from './core/compositor.js';
import { createScroll } from './core/scroll.js';
import { createAudio } from './core/audio.js';
import { createFrozen } from './worlds/frozen.js';
import { createInkTown } from './worlds/inktown.js';

gsap.registerPlugin(ScrambleTextPlugin);

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const T0 = 0.8;

/* ---------- Renderer ---------- */

const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const MAX_DPR = Math.min(window.devicePixelRatio, 1.5);
let dpr = MAX_DPR;
let width = 1;
let height = 1;

const labels = createLabels($('#labels'));
const worlds = [createFrozen(renderer, labels), createInkTown(renderer, labels)];
const compositor = createCompositor();
const scroll = createScroll(worlds.length, { transitionStart: T0 });
const audio = createAudio();
const rtA = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const rtB = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });

function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height, false);
  const pw = Math.round(width * dpr);
  const ph = Math.round(height * dpr);
  rtA.setSize(pw, ph);
  rtB.setSize(pw, ph);
  compositor.uniforms.uRes.value.set(pw, ph);
  worlds.forEach((w) => w.resize(width, height, dpr));
}
window.addEventListener('resize', resize);
resize();

const pointer = new THREE.Vector2();
window.addEventListener('pointermove', (e) => pointer.set((e.clientX / width) * 2 - 1, -(e.clientY / height) * 2 + 1));

/* ---------- Text scramble ---------- */

const GLYPHS = '░▒<>/\\|=+-_*#';
function scramble(root) {
  root.querySelectorAll('[data-scramble]').forEach((el, k) => {
    const text = (el.dataset.text ??= el.textContent);
    el.textContent = '';
    gsap.to(el, { duration: 0.9, delay: k * 0.07, scrambleText: { text, chars: GLYPHS, speed: 0.7 } });
  });
}
labels.onShow = scramble;

/* ---------- Picks ---------- */

const STORE = 'river-taste-v2';
const picks = JSON.parse(localStorage.getItem(STORE) || '{}');
const worldTitles = { 'world-frozen': 'World A · Frozen River', 'world-ink': 'World B · Ink Town' };
const ingredientTitles = Object.fromEntries($$('[data-pick]').map((el) => [el.dataset.pick, el.dataset.title]));
const titles = { ...worldTitles, ...ingredientTitles };

function savePicks() {
  localStorage.setItem(STORE, JSON.stringify(picks));
  $$('[data-pick]').forEach((el) =>
    el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', picks[el.dataset.pick] === b.dataset.v)),
  );
  const id = `world-${worlds[displayed]?.name}`;
  $$('[data-verdict] button').forEach((b) => b.classList.toggle('on', picks[id] === b.dataset.v));
}
const toggle = (id, v) => {
  if (picks[id] === v) delete picks[id];
  else picks[id] = v;
  savePicks();
};
$$('[data-pick] button').forEach((b) => b.addEventListener('click', () => toggle(b.closest('[data-pick]').dataset.pick, b.dataset.v)));
$$('[data-verdict] button').forEach((b) => b.addEventListener('click', () => toggle(`world-${worlds[displayed].name}`, b.dataset.v)));

$('[data-copy]').addEventListener('click', async () => {
  const group = (v) => {
    const items = Object.entries(picks)
      .filter(([, x]) => x === v)
      .map(([id]) => `- ${titles[id] ?? id}`);
    return `${v.toUpperCase()}\n${items.length ? items.join('\n') : '- (none)'}`;
  };
  const text = `River of Life — taste board v0.2 picks\n\n${['keep', 'maybe', 'drop'].map(group).join('\n\n')}`;
  try {
    await navigator.clipboard.writeText(text);
    $('.copy-status').textContent = 'COPIED. PASTE IT IN THE CHAT.';
  } catch {
    $('.copy-status').textContent = 'CLIPBOARD BLOCKED';
  }
});

/* ---------- Panels ---------- */

const memoryPanel = $('.memory');
const briefPanel = $('.brief');
const panelsOpen = () => memoryPanel.classList.contains('open') || briefPanel.classList.contains('open');

function openMemory(index) {
  const m = worlds[0].memories[index];
  $('.m-id').textContent = m.id;
  $('.m-title').textContent = m.title;
  $('.m-meta').textContent = `${m.chapter} · ${m.meta}`;
  $('.m-prompt').textContent = m.prompt;
  memoryPanel.classList.add('open');
  worlds[0].focus(index);
  scroll.locked = true;
  gsap.fromTo('.m-title', { scrambleText: '' }, { duration: 1, scrambleText: { text: m.title, chars: GLYPHS } });
}
function closePanels() {
  if (memoryPanel.classList.contains('open')) worlds[0].focus(-1);
  memoryPanel.classList.remove('open');
  briefPanel.classList.remove('open');
  scroll.locked = !entered;
}
$('[data-close-memory]').addEventListener('click', closePanels);
$('[data-close-brief]').addEventListener('click', closePanels);
$('[data-open-brief]').addEventListener('click', () => {
  briefPanel.classList.add('open');
  scroll.locked = true;
});
window.addEventListener('keydown', (e) => e.key === 'Escape' && closePanels());

$('#gl').addEventListener('click', () => {
  if (!entered || panelsOpen() || frame.index !== 0 || frame.trans > 0) return;
  const hit = worlds[0].pick(pointer);
  if (hit >= 0) openMemory(hit);
});

/* ---------- Chrome ---------- */

const soundBtn = $('.sound');
const setSound = (on) => (soundBtn.textContent = `SOUND: ${audio.toggle(on) ? 'ON' : 'OFF'}`);
soundBtn.addEventListener('click', () => setSound(!audio.enabled));
$$('[data-go]').forEach((b) => b.addEventListener('click', () => !panelsOpen() && scroll.goTo(+b.dataset.go, 2.4)));

const ui = $('.ui');
const titleEls = $$('[data-title]');
const navEls = $$('[data-go]');
const trackDot = $('.track i');
const hint = $('.hint');
let displayed = -1;
let entered = false;

function updateChrome(index, current, local, trans) {
  if (current !== displayed) {
    displayed = current;
    document.body.dataset.world = current;
    audio.setWorld(current);
    navEls.forEach((b, k) => b.classList.toggle('on', k === current));
    savePicks();
    if (entered) scramble(titleEls[current]);
  }
  titleEls.forEach((el, k) => {
    const o = entered && k === index && trans === 0 ? 1 - THREE.MathUtils.smoothstep(local, 0.03, 0.12) : 0;
    el.style.opacity = o;
    el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
  });
  ui.classList.toggle('tear', trans > 0.04 && trans < 0.96);
  trackDot.style.left = `${Math.min(1, scroll.p / (worlds.length - 1)) * 100}%`;
  hint.style.opacity = entered && index === 0 && local < 0.04 ? 0.7 : 0;
}

/* ---------- Adaptive resolution ---------- */

const perf = { wait: 2, time: 0, frames: 0, flips: 0, dir: 0 };
function adapt(dt) {
  if (perf.flips >= 4 || (perf.wait -= dt) > 0) return;
  perf.time += dt;
  perf.frames++;
  if (perf.time < 3) return;
  const fps = perf.frames / perf.time;
  perf.time = perf.frames = 0;
  let next = dpr;
  if (fps < 40) next = Math.max(MAX_DPR * 0.6, dpr - 0.15);
  else if (fps > 58) next = Math.min(MAX_DPR, dpr + 0.15);
  if (next === dpr) return;
  const dir = Math.sign(next - dpr);
  if (perf.dir && dir !== perf.dir) perf.flips++;
  perf.dir = dir;
  dpr = next;
  resize();
}

/* ---------- Frame ---------- */

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const t = now / 1000;

  scroll.update(dt);
  const index = Math.min(Math.floor(scroll.p), worlds.length - 1);
  const l = scroll.p - index;
  const hasNext = index < worlds.length - 1;
  const trans = hasNext && l > T0 ? (l - T0) / (1 - T0) : 0;
  const local = hasNext ? Math.min(l / T0, 1) : l;
  const interactive = entered && trans === 0 && !panelsOpen();
  frame.index = index;
  frame.trans = trans;

  const a = worlds[index];
  const state = a.update(t, dt, local, pointer, interactive);
  a.render(renderer, rtA);

  const u = compositor.uniforms;
  u.tA.value = rtA.texture;
  u.uToneA.value = a.tone;
  u.uProgress.value = trans;
  u.uTime.value = t;
  if (trans > 0) {
    const b = worlds[index + 1];
    b.update(t, dt, 0, pointer, false);
    b.render(renderer, rtB);
    u.tB.value = rtB.texture;
    u.uToneB.value = b.tone;
  }
  compositor.render(renderer);

  document.body.style.cursor = index === 0 && state?.hovered >= 0 ? 'pointer' : '';
  labels.update(a.camera, width, height, index, interactive);
  updateChrome(index, trans > 0.5 ? index + 1 : index, local, trans);
  audio.setEnergy(Math.abs(scroll.vel));
  adapt(dt);
}

/* ---------- Boot ---------- */

async function boot() {
  const bar = $('.load-bar');
  const text = $('.load-text');
  const spin = setInterval(() => {
    bar.textContent = Array.from({ length: 9 }, () => '-=+'[Math.floor(Math.random() * 3)]).join('');
  }, 90);

  const steps = ['PRESSING MEMORIES INTO ICE', 'DRAWING THE TOWN IN INK'];
  for (let k = 0; k < worlds.length; k++) {
    text.textContent = steps[k];
    const w = worlds[k];
    w.update(0, 0, 0, pointer, false);
    await renderer.compileAsync(w.scene, w.camera);
    w.render(renderer, rtA);
    await new Promise((r) => setTimeout(r, 30));
  }
  text.textContent = 'THE RIVER IS READY';
  clearInterval(spin);
  bar.textContent = '=========';
  $('.loader').classList.add('ready');
  requestAnimationFrame(frame);
}

$$('[data-enter]').forEach((b) =>
  b.addEventListener('click', () => {
    if (b.dataset.enter === 'sound') setSound(true);
    worlds[0].playIntro();
    gsap.to('.loader', { autoAlpha: 0, duration: 1.2, ease: 'power2.inOut' });
    document.body.classList.remove('is-loading');
    gsap.delayedCall(2.2, () => {
      entered = true;
      scroll.locked = false;
      scramble(titleEls[0]);
    });
  }),
);

if (import.meta.env.DEV) window.__river = { scroll, worlds };

boot();
