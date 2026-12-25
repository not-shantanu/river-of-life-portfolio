import '@fontsource/tiro-devanagari-marathi/latin-400.css';
import '@fontsource/hind/latin-400.css';
import '@fontsource/hind/latin-500.css';
import '@fontsource/hind/latin-600.css';
import './style.css';
import * as THREE from 'three';
import './core/safe.js';
import gsap from 'gsap';
import { createLabels } from './core/labels.js';
import { createCompositor } from './core/compositor.js';
import { createRiverScroll } from './core/riverScroll.js';
import { createAudio } from './core/audio.js';
import { detectQuality } from './core/quality.js';
import { CHAPTERS } from './river/story.js';
import { createHub } from './worlds/hub.js';
import { drawRiver, stopFor, fillAbout, sheetFor, fillProducts } from './ui.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const body = document.body;

fillAbout($('[data-about-body]'));
fillProducts($('[data-products]'));
const river = drawRiver();
if (matchMedia('(pointer: coarse)').matches) $('[data-how]').textContent = 'Swipe';

/* ---------- Renderer ---------- */

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance' });
} catch {
  // No 3D here: the whole story is still readable.
  body.classList.add('no-gl');
  $('[data-about]').inert = false;
}
if (renderer) start(renderer);

async function start(renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const quality = detectQuality(renderer.getContext());
  const maxDpr = Math.min(window.devicePixelRatio || 1, quality.dpr);
  let dpr = maxDpr;
  let width = 1;
  let height = 1;

  const labels = createLabels($('#labels'));
  const compositor = createCompositor();
  const scroll = createRiverScroll();
  const audio = createAudio();

  let mode = 'river'; // 'river' | 'world'
  let entered = false;
  let fade = 0;
  let study = null;
  let bloomWorld = null;
  const pointer = new THREE.Vector2();
  const still = new THREE.Vector2();
  window.addEventListener('pointermove', (e) => e.pointerType !== 'touch' && pointer.set((e.clientX / width) * 2 - 1, -(e.clientY / height) * 2 + 1));

  /* ---------- Loading: the line fills as real work completes ---------- */

  const loadText = $('[data-load-text]');
  river.loading(0.06);
  const step = async (label, amount) => {
    loadText.textContent = label;
    river.loading(amount);
    await new Promise((r) => setTimeout(r, 30));
  };

  const hub = await createHub(renderer, quality, step);

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    compositor.uniforms.uRes.value.set(Math.round(width * dpr), Math.round(height * dpr));
    hub.resize(width, height, dpr);
    bloomWorld?.setSize(width, height, dpr);
    study?.resize(width, height);
    river.layout();
  }
  window.addEventListener('resize', resize);
  resize();

  /* ---------- The study is only fetched once the river is running ---------- */

  let studyReady = null;
  const loadStudy = () =>
    (studyReady ??= (async () => {
      const [{ createStudy }, { createBloomPipe }] = await Promise.all([import('./worlds/study.js'), import('./core/bloomPipe.js'), document.fonts.ready]);
      const s = createStudy(renderer, labels);
      const b = createBloomPipe(renderer);
      b.setSize(width, height, dpr);
      s.resize(width, height);
      s.update(0, 0, 0, still, false);
      await renderer.compileAsync(s.scene, s.camera);
      study = s;
      bloomWorld = b;
    })());

  /* ---------- About ---------- */

  const about = $('[data-about]');
  let opener = null;
  const aboutOpen = () => about.classList.contains('open');
  function setAbout(on) {
    if (on) opener = document.activeElement;
    about.classList.toggle('open', on);
    about.inert = !on;
    scroll.locked = on || !entered || mode !== 'river';
    if (on) $('[data-close-about]').focus({ preventScroll: true });
    else opener?.focus({ preventScroll: true });
  }
  $$('[data-open-about]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.preventDefault();
      setAbout(true);
    }),
  );
  $('[data-close-about]').addEventListener('click', () => setAbout(false));

  /* ---------- Stepping into a chapter and back ---------- */

  const sheet = $('[data-sheet]');
  const sheetBody = $('[data-sheet-body]');
  const enterBtn = $('[data-enter-btn]');
  let entering = false;

  async function enterWorld(ch) {
    if (!entered || entering || mode !== 'river' || !ch?.enterable || aboutOpen()) return;
    entering = true;
    enterBtn.textContent = study ? 'Step inside' : 'Opening the door';
    await loadStudy();
    enterBtn.textContent = 'Step inside';
    entering = false;
    mode = 'world';
    scroll.locked = true;
    body.classList.add('in-world');
    sheetBody.replaceChildren(sheetFor(ch));
    sheet.scrollTop = 0;
    study.playIntro(ch);
    const v = { v: fade };
    gsap.to(v, { v: 1, duration: calm ? 0.4 : 1.9, ease: 'power2.inOut', onUpdate: () => (fade = v.v) });
    gsap.delayedCall(calm ? 0.2 : 1.1, () => {
      if (mode !== 'world') return;
      sheet.classList.add('open');
      sheet.inert = false;
      sheet.setAttribute('aria-hidden', 'false');
      $('[data-leave]').focus({ preventScroll: true });
    });
  }

  function leaveWorld(then) {
    if (mode !== 'world') return then?.();
    sheet.classList.remove('open');
    sheet.inert = true;
    sheet.setAttribute('aria-hidden', 'true');
    const v = { v: fade };
    gsap.killTweensOf(v);
    gsap.to(v, {
      v: 0,
      duration: calm ? 0.4 : 1.4,
      ease: 'power2.inOut',
      onUpdate: () => (fade = v.v),
      onComplete() {
        mode = 'river';
        scroll.locked = !entered;
        body.classList.remove('in-world');
        body.style.cursor = '';
        enterBtn.focus({ preventScroll: true });
        then?.();
      },
    });
  }
  enterBtn.addEventListener('click', () => enterWorld(hub.activeChapter));
  $('[data-leave]').addEventListener('click', () => leaveWorld());
  $('#gl').addEventListener('click', () => mode === 'world' && fade > 0.9 && study.click());
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (aboutOpen()) setAbout(false);
    else if (mode === 'world' && !study.back()) leaveWorld();
  });

  /* ---------- Chapter text and river line ---------- */

  const card = $('[data-chapter]');
  const opening = $('[data-opening]');
  const products = $('[data-products]');
  let shown = null;
  let swap = null;
  function showChapter(ch) {
    if (ch === shown) return;
    shown = ch;
    clearTimeout(swap);
    card.classList.add('off');
    swap = setTimeout(
      () => {
        card.hidden = !ch;
        if (!ch) return;
        $('[data-ch-title]').textContent = ch.title;
        $('[data-ch-native]').textContent = ch.native;
        $('[data-ch-years]').textContent = ch.when;
        $('[data-ch-line]').textContent = ch.line;
        enterBtn.hidden = !ch.enterable;
        products.hidden = ch.enterable;
        void card.offsetWidth;
        card.classList.remove('off');
      },
      card.hidden ? 0 : 320,
    );
  }
  river.stops((ch) => {
    if (!entered || aboutOpen()) return;
    const from = scroll.p;
    history.replaceState(null, '', `#${ch.id}`);
    leaveWorld(() => scroll.goTo(stopFor(ch), calm ? 0.01 : Math.min(6, 2.2 + Math.abs(ch.t - from) * 6)));
  });

  const soundBtn = $('[data-sound]');
  const setSound = (on) => {
    const now = audio.toggle(on);
    soundBtn.textContent = now ? 'Sound on' : 'Sound off';
    soundBtn.setAttribute('aria-pressed', String(!!now));
  };
  soundBtn.addEventListener('click', () => setSound(!audio.enabled));

  /* ---------- Resolution follows the frame rate ---------- */

  const perf = { wait: 2.5, time: 0, frames: 0, flips: 0, dir: 0 };
  function adapt(dt) {
    if (perf.flips >= 3 || (perf.wait -= dt) > 0) return;
    perf.time += dt;
    perf.frames++;
    if (perf.time < 1.6) return;
    const fps = perf.frames / perf.time;
    perf.time = perf.frames = 0;
    let next = dpr;
    if (fps < 45) next = Math.max(Math.min(0.7, maxDpr), dpr * (fps < 28 ? 0.72 : 0.86));
    else if (fps > 57) next = Math.min(maxDpr, dpr * 1.12);
    if (Math.abs(next - dpr) < 0.02) return;
    const dir = Math.sign(next - dpr);
    if (perf.dir && dir !== perf.dir) perf.flips++;
    perf.dir = dir;
    dpr = next;
    perf.wait = 0.6;
    resize();
  }

  /* ---------- Frame ---------- */

  let last = performance.now();
  function draw(t, dt) {
    const inWorld = mode === 'world';
    const u = compositor.uniforms;
    if (!inWorld) scroll.update(dt);
    // Once the room fills the screen the river behind it is not drawn at all.
    if (!inWorld || fade < 0.995) {
      hub.update(t, dt, scroll.p, calm ? still : pointer);
      u.tA.value = hub.render();
      u.uExposureA.value = hub.exposure;
      u.tBloom.value = hub.pipe.bloom.texture;
      u.tRays.value = hub.pipe.rays.texture;
    }
    if (inWorld) {
      study.update(t, dt, 1, pointer, fade > 0.9 && !aboutOpen());
      u.tB.value = bloomWorld.render(study.scene, study.camera);
    }
    u.uProgress.value = inWorld ? fade : 0;
    u.uTime.value = t;
    compositor.render(renderer);
    if (inWorld && study) labels.update(study.camera, width, height, 'study', fade > 0.9 && !aboutOpen());
    else labels.update(hub.camera, width, height, 'hub', false);

    if (!inWorld) {
      const past = scroll.p > 0.035;
      opening.style.opacity = entered && !past ? 1 : 0;
      showChapter(entered && past ? hub.activeChapter : null);
      river.progress(scroll.p, hub.activeChapter);
      audio.setWorld(Math.min(3, Math.floor(scroll.p * 4)));
    }
    audio.setEnergy(Math.abs(scroll.vel) + (inWorld ? 0.2 : 0));
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    draw(now / 1000, dt);
    adapt(dt);
  }

  /* ---------- Boot ---------- */

  hub.lift = 1;
  hub.update(0, 0, 0, still);
  await step('Letting the water in', 0.85);
  await renderer.compileAsync(hub.scene, hub.camera);
  draw(0, 0);
  await step('The river is ready', 1);
  $('[data-loader]').classList.add('ready');
  if (import.meta.env.DEV) window.__river = { gsap, scroll, hub, enterWorld, leaveWorld, draw, renderer, quality, loadStudy, get study() { return study; }, set entered(v) { entered = v; } };

  requestAnimationFrame((now) => {
    last = now;
    frame(now);
  });
  hub.sky.sharpen();

  $$('[data-begin]').forEach((b) =>
    b.addEventListener('click', () => {
      if (body.classList.contains('begun')) return;
      body.classList.add('begun');
      if (b.dataset.begin === 'sound') setSound(true);
      gsap.to('[data-loader]', { autoAlpha: 0, duration: 1, ease: 'power2.inOut' });
      const target = CHAPTERS.find((c) => `#${c.id}` === location.hash);
      const v = { v: 1 };
      gsap.to(v, { v: 0, duration: calm ? 0.01 : 4.2, delay: 0.3, ease: 'power2.inOut', onUpdate: () => (hub.lift = v.v) });
      gsap.delayedCall(calm ? 0.1 : 3.2, () => {
        body.classList.remove('is-loading');
        entered = true;
        scroll.locked = aboutOpen();
        if (target) scroll.goTo(stopFor(target), calm ? 0.01 : 4);
        setTimeout(loadStudy, 3500);
      });
    }),
  );
}
