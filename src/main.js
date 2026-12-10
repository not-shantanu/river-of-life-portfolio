import './style.css';
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';
import { createLabels } from './core/labels.js';
import { createCompositor } from './core/compositor.js';
import { createBloomPipe } from './core/bloomPipe.js';
import { createRiverScroll } from './core/riverScroll.js';
import { createAudio } from './core/audio.js';
import { CHAPTERS } from './river/story.js';
import { createHub } from './worlds/hub.js';
import { SHADOWS } from './core/flags.js';
import { createStudy } from './worlds/study.js';

gsap.registerPlugin(ScrambleTextPlugin);

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = SHADOWS;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// Hot-sharp pixels: push device pixel ratio hard.
// Standard-density screens are supersampled at 2x; alpha-tested foliage has no other anti-aliasing.
const MAX_DPR = Math.min(Math.max(window.devicePixelRatio, 2), 2.25);
let dpr = MAX_DPR;
let width = 1;
let height = 1;

const labels = createLabels($('#labels'));
// Let the loading screen paint before the heavy world building starts.
await new Promise((r) => setTimeout(r, 60));
const hub = createHub(renderer, labels);
// Every chapter's ENTER WORLD leads through the portal into the same study.
// Built on first use.
let study = null;
let studyLoading = null;

const compositor = createCompositor();
// The hub has its own atmosphere chain; worlds keep the bloom pipe so their buffers never collide.
const bloomWorld = createBloomPipe(renderer);
const scroll = createRiverScroll();
const audio = createAudio();

let mode = 'river'; // 'river' | 'world'
let activeWorldId = null;
let entered = false;
let enterProgress = 0;
let worldLocal = 0;

function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height, false);
  const pw = Math.round(width * dpr);
  const ph = Math.round(height * dpr);
  bloomWorld.setSize(width, height, dpr);
  compositor.uniforms.uRes.value.set(pw, ph);
  hub.resize(width, height);
  study?.resize(width, height, dpr);
}
window.addEventListener('resize', resize);
resize();

const pointer = new THREE.Vector2();
window.addEventListener('pointermove', (e) => pointer.set((e.clientX / width) * 2 - 1, -(e.clientY / height) * 2 + 1));

const GLYPHS = '░▒<>/\\|=+-_*#';
function scramble(root) {
  root.querySelectorAll('[data-scramble]').forEach((el, k) => {
    const text = (el.dataset.text ??= el.textContent);
    el.textContent = '';
    gsap.to(el, { duration: 0.9, delay: k * 0.07, scrambleText: { text, chars: GLYPHS, speed: 0.7 } });
  });
}
labels.onShow = scramble;

/* ---------- Panels ---------- */

const briefPanel = $('.brief');
const panelsOpen = () => briefPanel.classList.contains('open');
function closePanels() {
  briefPanel.classList.remove('open');
  if (mode === 'river') scroll.locked = !entered;
}
$('[data-close-brief]').addEventListener('click', closePanels);
$('[data-open-brief]').addEventListener('click', () => {
  briefPanel.classList.add('open');
  scroll.locked = true;
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (panelsOpen()) closePanels();
    else if (mode === 'world' && !study.back()) leaveWorld();
  }
  if ((e.key === 'e' || e.key === 'E') && mode === 'river' && hub.activeChapter) enterWorld(hub.activeChapter.id);
});

/* ---------- Enter / leave worlds ---------- */

const enterCta = $('[data-enter-world]');
const leaveBtn = $('[data-leave-world]');
const titleRiver = $('[data-title-river]');
const titleWorld = $('[data-title-world]');

async function buildStudy() {
  const built = createStudy(renderer, labels);
  built.resize(width, height, dpr);
  built.update(0, 0, 0, pointer, false);
  renderer.setRenderTarget(bloomWorld.target);
  const compiled = renderer.compileAsync(built.scene, built.camera);
  renderer.setRenderTarget(null);
  await compiled;
  study = built;
}

async function enterWorld(id) {
  const ch = CHAPTERS.find((c) => c.id === id);
  const ready = () => entered && mode === 'river' && ch?.enterable && !panelsOpen();
  if (!ready()) return;
  if (!study) {
    if (studyLoading) return;
    $('[data-enter-btn]').textContent = 'OPENING…';
    studyLoading = buildStudy();
    await studyLoading;
    studyLoading = null;
    if (!ready()) return;
  }
  activeWorldId = id;
  mode = 'world';
  scroll.locked = true;
  worldLocal = 0;
  document.body.dataset.mode = 'world';
  document.body.dataset.world = id;
  leaveBtn.hidden = false;
  enterCta.hidden = true;
  titleRiver.hidden = true;
  titleWorld.hidden = false;
  $('[data-world-num]').textContent = `WORLD ${ch.numeral} / 05 — ${ch.place.toUpperCase()}`;
  $('[data-world-title]').textContent = ch.title;
  $('[data-world-line]').textContent = ch.line;
  scramble(titleWorld);
  study.playIntro(ch);
  const fade = { v: 0 };
  const tour = { v: 0 };
  gsap.to(fade, {
    v: 1,
    duration: 2.2,
    ease: 'power2.inOut',
    onUpdate: () => {
      enterProgress = fade.v;
    },
  });
  gsap.to(tour, {
    v: 1,
    duration: 8,
    ease: 'none',
    onUpdate: () => {
      worldLocal = tour.v;
    },
  });
}

function leaveWorld() {
  if (mode !== 'world') return;
  const fade = { v: enterProgress };
  gsap.to(fade, {
    v: 0,
    duration: 1.6,
    ease: 'power3.inOut',
    onUpdate: () => {
      enterProgress = fade.v;
    },
    onComplete() {
      mode = 'river';
      activeWorldId = null;
      document.body.dataset.mode = 'river';
      delete document.body.dataset.world;
      leaveBtn.hidden = true;
      titleWorld.hidden = true;
      titleRiver.hidden = false;
      scroll.locked = !entered;
      scramble(titleRiver);
    },
  });
}

$('[data-enter-btn]').addEventListener('click', () => hub.activeChapter && enterWorld(hub.activeChapter.id));
leaveBtn.addEventListener('click', leaveWorld);
$('#gl').addEventListener('click', () => mode === 'world' && enterProgress > 0.85 && !panelsOpen() && study.click());

$$('[data-go]').forEach((b) =>
  b.addEventListener('click', () => {
    if (panelsOpen()) return;
    if (mode === 'world') leaveWorld();
    const ch = CHAPTERS.find((c) => c.id === b.dataset.go);
    if (ch) scroll.goTo(ch.t, 2.8);
  }),
);

/* ---------- Chrome ---------- */

const soundBtn = $('.sound');
const setSound = (on) => (soundBtn.textContent = `SOUND: ${audio.toggle(on) ? 'ON' : 'OFF'}`);
soundBtn.addEventListener('click', () => setSound(!audio.enabled));
const hint = $('.hint');
const chapterBtns = $$('[data-go]');
const tracks = $$('.chapters .track i');

function updateChrome(state) {
  const ch = state?.activeChapter;
  if (mode === 'river') {
    enterCta.hidden = !(entered && ch);
    if (ch) {
      $('[data-cta-meta]').textContent = `CHAPTER ${ch.numeral} · ${ch.title.toUpperCase()} · ${ch.place.toUpperCase()}`;
      $('[data-cta-docks]').textContent = ch.docks.map((d) => `${d.label}: ${d.hint}`).join('  ·  ');
      const btn = $('[data-enter-btn]');
      if (ch.enterable) {
        btn.hidden = false;
        btn.textContent = studyLoading ? 'OPENING…' : 'ENTER WORLD';
      } else {
        btn.hidden = true;
      }
    }
    const t = scroll.p;
    titleRiver.style.opacity = entered && t < 0.05 ? 1 - THREE.MathUtils.smoothstep(t, 0.02, 0.05) : 0;
    hint.style.opacity = entered && t < 0.04 ? 1 : 0;
    chapterBtns.forEach((b) => {
      const c = CHAPTERS.find((x) => x.id === b.dataset.go);
      b.classList.toggle('on', !!c && Math.abs(t - c.t) < 0.05);
    });
    tracks.forEach((el, i) => {
      const a = CHAPTERS[i]?.t ?? 0;
      const b = CHAPTERS[i + 1]?.t ?? 1;
      const u = THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
      el.style.transform = `scaleX(${u})`;
    });
    audio.setWorld(Math.min(3, Math.floor(t * 4)));
  } else {
    enterCta.hidden = true;
    hint.style.opacity = 0;
  }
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
  if (fps < 38) next = Math.max(MAX_DPR * 0.55, dpr - 0.15);
  else if (fps > 56) next = Math.min(MAX_DPR, dpr + 0.15);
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

  if (mode === 'river') scroll.update(dt);

  const state = hub.update(t, dt, scroll.p);

  const u = compositor.uniforms;
  // Hub: scene → AO → clouds + sky + aerial perspective → bloom (HDR) → our grade compositor.
  u.tA.value = hub.render();
  u.uToneA.value = hub.tone;
  u.uExposureA.value = hub.exposure;
  u.uProgress.value = mode === 'world' ? enterProgress : 0;
  u.uTime.value = t;

  if (mode === 'world' && activeWorldId) {
    const interactive = enterProgress > 0.85 && !panelsOpen();
    study.update(t, dt, worldLocal, pointer, interactive);
    u.tB.value = bloomWorld.render(study.scene, study.camera);
    u.uToneB.value = study.tone;
  }

  compositor.render(renderer);

  const inWorld = mode === 'world' && enterProgress > 0.5;
  labels.update(inWorld ? study.camera : hub.camera, width, height, inWorld ? 'study' : 'hub', entered && !panelsOpen());
  updateChrome(state);
  audio.setEnergy(Math.abs(scroll.vel) + (mode === 'world' ? 0.2 : 0));
  adapt(dt);
}

/* ---------- Boot ---------- */

async function boot() {
  const text = $('.load-text');
  // Lighting first: materials built before the sky exists would all be built again.
  text.textContent = 'Lighting the sky';
  await hub.atmos.ready;
  hub.update(0, 0, 0);

  text.textContent = 'Carving the riverbed';
  await hub.compile();
  hub.render();

  text.textContent = 'The river is ready';
  $('.loader').classList.add('ready');
  requestAnimationFrame(frame);

  // Grass, trees and the sea arrive after the first view, one at a time.
  await hub.addDetails(() => new Promise((r) => setTimeout(r, 120)));
  document.body.dataset.complete = '';
}

$$('[data-enter]').forEach((b) =>
  b.addEventListener('click', () => {
    if (b.dataset.enter === 'sound') setSound(true);
    hub.playIntro();
    gsap.to('.loader', { autoAlpha: 0, duration: 1.2, ease: 'power2.inOut' });
    document.body.classList.remove('is-loading');
    gsap.delayedCall(2.4, () => {
      entered = true;
      scroll.locked = false;
      scramble(titleRiver);
      // Drift down to just before the Nanded house unless the visitor has already started scrolling.
      gsap.delayedCall(1.4, () => {
        if (mode === 'river' && scroll.target < 0.01 && !panelsOpen()) scroll.goTo(CHAPTERS[0].t - 0.005, 3.4);
      });
    });
  }),
);

if (import.meta.env.DEV) window.__river = { scroll, hub, enterWorld, leaveWorld };

boot();
