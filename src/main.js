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
  readOnly();
}
if (renderer)
  start(renderer).catch((e) => {
    console.error(e);
    readOnly();
  });

/** No 3D here, or it could not start: the whole story is still readable as a page. */
function readOnly() {
  body.classList.add('no-gl');
  body.classList.remove('is-loading');
  $('[data-about]').inert = false;
  $('[data-ui]').inert = true;
}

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

  const labels = createLabels($('[data-labels]'));
  const compositor = createCompositor();
  const scroll = createRiverScroll();
  const audio = createAudio();

  let mode = 'river'; // 'river' | 'world'
  let entered = false;
  const portal = { v: 0 };
  let opening3 = null;
  let paused = calm;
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
      renderer.setRenderTarget(hub.pipe.frame);
      const ready = renderer.compileAsync(s.scene, s.camera);
      renderer.setRenderTarget(null);
      await ready;
      study = s;
      bloomWorld = b;
    })().catch((e) => {
      // Let the next press try again.
      studyReady = null;
      throw e;
    }));

  /* ---------- About ---------- */

  const about = $('[data-about]');
  let opener = null;
  const aboutOpen = () => about.classList.contains('open');
  function setAbout(on) {
    if (on) opener = document.activeElement;
    about.classList.toggle('open', on);
    about.inert = !on;
    // While the panel is open nothing behind it can be reached or read.
    $('[data-ui]').inert = on || mode === 'world';
    $('[data-labels]').inert = on;
    if (mode === 'world') sheet.inert = on;
    body.classList.toggle('reading', on);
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
    try {
      await loadStudy();
      await study.prepare(ch);
    } catch {
      enterBtn.textContent = 'Could not load. Try again';
      return;
    } finally {
      entering = false;
    }
    enterBtn.textContent = 'Step inside';
    mode = 'world';
    scroll.locked = true;
    $('[data-ui]').inert = true;
    body.classList.add('in-world');
    sheetBody.replaceChildren(sheetFor(ch));
    sheet.scrollTop = 0;
    study.playIntro(ch, paused);
    gsap.killTweensOf(portal);
    gsap.to(portal, { v: 1, duration: paused ? 0.5 : 1.9, ease: 'power2.inOut' });
    opening3 = gsap.delayedCall(paused ? 0.3 : 1.1, () => {
      sheet.classList.add('open');
      sheet.inert = false;
      $('[data-leave]').focus({ preventScroll: true });
    });
  }

  function leaveWorld(then) {
    if (mode !== 'world') return then?.();
    // Leaving early must also cancel the sheet that was about to slide in.
    opening3?.kill();
    sheet.classList.remove('open');
    sheet.inert = true;
    gsap.killTweensOf(portal);
    gsap.to(portal, {
      v: 0,
      duration: paused ? 0.4 : 1.4,
      ease: 'power2.inOut',
      onComplete() {
        mode = 'river';
        scroll.locked = !entered || aboutOpen();
        $('[data-ui]').inert = aboutOpen();
        body.classList.remove('in-world');
        body.style.cursor = '';
        enterBtn.focus({ preventScroll: true });
        then?.();
      },
    });
  }
  enterBtn.addEventListener('click', () => enterWorld(hub.activeChapter));
  $('[data-leave]').addEventListener('click', () => leaveWorld());
  $('#gl').addEventListener('click', (e) => {
    if (mode !== 'world' || portal.v < 0.9) return;
    study.click(still.set((e.clientX / width) * 2 - 1, 1 - (e.clientY / height) * 2));
    still.set(0, 0);
  });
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
  const setSound = (on) => soundBtn.setAttribute('aria-pressed', String(!!audio.toggle(on)));

  /* Stops water, wind, birds and boat. Scrolling still moves you, because you asked it to. */
  const pauseBtn = $('[data-pause]');
  const setPaused = (on) => {
    paused = on;
    pauseBtn.setAttribute('aria-pressed', String(on));
    compositor.uniforms.uCalm.value = on ? 1 : 0;
  };
  pauseBtn.addEventListener('click', () => setPaused(!paused));
  setPaused(paused);
  soundBtn.addEventListener('click', () => setSound(!audio.enabled));

  /* ---------- Resolution follows the frame rate ---------- */

  const perf = { wait: 2.5, time: 0, frames: 0, fps: 0, last: 0, done: false, grass: 1 };
  function adapt(dt) {
    if (perf.done || document.hidden || (perf.wait -= dt) > 0) return;
    perf.time += dt;
    perf.frames++;
    if (perf.time < 1.6) return;
    const fps = perf.frames / perf.time;
    perf.time = perf.frames = 0;
    // The last cut bought nothing, so pixels were not the problem (a battery saver, say). Undo it.
    if (perf.last < 0 && fps < perf.fps * 1.06) {
      dpr = Math.min(maxDpr, dpr / 0.84);
      perf.done = true;
      resize();
      return;
    }
    perf.fps = fps;
    if (fps >= 45) {
      perf.last = 0;
      if (fps > 57 && dpr < maxDpr - 0.02 && perf.grass === 1) {
        dpr = Math.min(maxDpr, dpr * 1.1);
        perf.wait = 1.5;
        resize();
      }
      return;
    }
    if (dpr <= Math.min(1, maxDpr) + 0.02 && perf.grass > 0.4) {
      // Thin the grass before the picture goes soft.
      perf.grass -= 0.3;
      perf.last = 0;
      hub.thinGrass(perf.grass);
    } else if (dpr > 0.7) {
      dpr = Math.max(0.7, dpr * 0.84);
      perf.last = -1;
      resize();
    } else perf.done = true;
    perf.wait = 0.6;
  }

  /* ---------- Frame ---------- */

  let last = performance.now();
  let clock = 40;
  function draw(t, dt) {
    const inWorld = mode === 'world';
    const u = compositor.uniforms;
    if (!inWorld) scroll.update(dt);
    // Once the room fills the screen the river behind it is not drawn at all.
    if (!inWorld || portal.v < 0.995) {
      hub.update(t, dt, scroll.p, paused ? still : pointer);
      u.tA.value = hub.render();
      u.uExposureA.value = hub.exposure;
      u.tBloom.value = hub.pipe.bloom.texture;
      u.tRays.value = hub.pipe.rays.texture;
    }
    if (inWorld) {
      study.update(t, dt, 1, pointer, portal.v > 0.9 && !aboutOpen());
      u.tB.value = bloomWorld.render(study.scene, study.camera);
    }
    u.uProgress.value = inWorld ? portal.v : 0;
    u.uTime.value = t;
    compositor.render(renderer);
    if (inWorld && study) labels.update(study.camera, width, height, 'study', portal.v > 0.9 && !aboutOpen());
    else labels.update(hub.camera, width, height, 'hub', false);

    if (!inWorld) {
      const past = scroll.p > stopFor(CHAPTERS[0]) * 0.65;
      opening.style.opacity = entered && !past ? 1 : 0;
      showChapter(entered && past ? hub.activeChapter : null);
      river.progress(scroll.p, hub.activeChapter);
      audio.setWorld(Math.min(3, Math.floor(scroll.p * 4)));
    }
    audio.setEnergy(Math.abs(scroll.vel), inWorld);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (lost) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    // Before drawing: a resize clears the canvas, and must never be what the visitor sees.
    adapt((now - last) / 1000);
    last = now;
    if (!paused) clock += dt;
    draw(clock, dt);
  }

  // A phone that takes the graphics memory back leaves a dead canvas. Say so and offer the way out.
  let lost = false;
  $('#gl').addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    const note = $('[data-loader]');
    gsap.killTweensOf(note);
    gsap.set(note, { autoAlpha: 1 });
    loadText.textContent = 'The river paused to save memory.';
    const b = $('[data-begin=sound]');
    b.textContent = 'Start it again';
    b.onclick = () => location.reload();
    $('[data-begin=quiet]').hidden = true;
  });

  /* ---------- Boot ---------- */

  hub.lift = 1;
  hub.update(0, 0, 0, still);
  await step('Letting the water in', 0.85);
  await hub.compile();
  draw(clock, 0);
  await step('The river is ready', 1);
  $('[data-loader]').classList.add('ready');
  if (import.meta.env.DEV) window.__river = { gsap, scroll, hub, enterWorld, leaveWorld, draw, renderer, quality, loadStudy, get study() { return study; }, set entered(v) { entered = v; } };

  requestAnimationFrame((now) => {
    last = now;
    frame(now);
  });
  hub.sky.sharpen().catch(() => {});

  $$('[data-begin]').forEach((b) =>
    b.addEventListener('click', () => {
      if (body.classList.contains('begun')) return;
      body.classList.add('begun');
      if (b.dataset.begin === 'sound') setSound(true);
      gsap.to('[data-loader]', { autoAlpha: 0, duration: 1, ease: 'power2.inOut' });
      const target = CHAPTERS.find((c) => `#${c.id}` === location.hash);
      const v = { v: 1 };
      gsap.to(v, { v: 0, duration: calm ? 0.01 : 5.4, delay: 0.2, ease: 'sine.inOut', onUpdate: () => (hub.lift = v.v) });
      gsap.delayedCall(calm ? 0.1 : 4.3, () => {
        body.classList.remove('is-loading');
        entered = true;
        scroll.locked = aboutOpen();
        if (target) scroll.goTo(stopFor(target), calm ? 0.01 : 4);
        setTimeout(() => loadStudy().catch(() => {}), 3500);
      });
    }),
  );
}
