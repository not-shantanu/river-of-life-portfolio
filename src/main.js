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
import { drawRiver, stopFor, fillAbout, sheetFor, fillProducts, insideOf, detailFor } from './ui.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
$('[data-about]').inert = true;
$('[data-sheet]').inert = true;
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
  const about = $('[data-about]');
  about.inert = false;
  about.setAttribute('role', 'main');
  about.removeAttribute('aria-modal');
  $('#about-title').setAttribute('aria-level', '1');
  $('[data-ui]').inert = true;
  $('[data-sheet]').inert = true;
}

// Always a way out of the loader: the same story as a page of text.
$('[data-read]').addEventListener('click', () => {
  readOnly();
  $('#about-title').setAttribute('tabindex', '-1');
  $('#about-title').focus();
});

async function start(renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // A phone that takes the graphics memory back leaves a dead canvas. Say so and offer the way out.
  let lost = false;
  $('#gl').addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    const note = $('[data-loader]');
    gsap.killTweensOf(note);
    gsap.set(note, { autoAlpha: 1 });
    $('[data-load-text]').textContent = 'The river paused to save memory.';
    note.classList.add('ready');
    const b = $('[data-begin=sound]');
    b.textContent = 'Start it again';
    b.onclick = () => location.reload();
    $('[data-begin=quiet]').hidden = true;
  });

  const quality = detectQuality(renderer.getContext());
  const maxDpr = Math.min(window.devicePixelRatio || 1, quality.dpr);
  let want = maxDpr;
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
    if (lost) return new Promise(() => {});
    loadText.textContent = label;
    river.loading(amount);
    await new Promise((r) => setTimeout(r, 30));
  };

  const hub = await createHub(renderer, quality, step);

  let quiet = 0;
  let ratioNext = 0;
  // The study is one still room, so it can afford sharper pixels than the river.
  const roomDpr = () => Math.max(dpr, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((quality.pixels * 1.3) / (width * height))));
  function canvas(ratio) {
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    compositor.uniforms.uRes.value.set(Math.round(width * ratio), Math.round(height * ratio));
  }
  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    // Big screens get a pixel budget, not a multiple of their size.
    dpr = Math.min(want, Math.sqrt(quality.pixels / (width * height)));
    quiet = 0;
    canvas(mode === 'world' ? roomDpr() : dpr);
    hub.resize(width, height, dpr);
    bloomWorld?.setSize(width, height, roomDpr());
    study?.resize(width, height);
    river.layout();
  }
  window.addEventListener('resize', () => {
    // Turning a phone changes where each place is best seen from, so a parked boat moves along with it.
    const at = mode === 'river' && entered && !scroll.tween ? hub.activeChapter : null;
    const parked = at && Math.abs(scroll.p - stopFor.last) < 0.012;
    resize();
    if (at) {
      if (parked) {
        scroll.jump(stopFor(at));
        hub.snap();
      }
      stopFor.last = stopFor(at);
    }
  });
  resize();

  /* ---------- The study is only fetched once the river is running ---------- */

  let studyReady = null;
  const loadStudy = () =>
    (studyReady ??= (async () => {
      const [{ createStudy }, { createBloomPipe }] = await Promise.all([import('./worlds/study.js'), import('./core/bloomPipe.js'), document.fonts.ready]);
      const s = createStudy(renderer, labels, quality);
      const b = createBloomPipe(renderer, quality);
      b.setSize(width, height, roomDpr());
      s.resize(width, height);
      s.update(0, 0, 0, still, false);
      renderer.setRenderTarget(hub.pipe.frame);
      const ready = renderer.compileAsync(s.scene, s.camera);
      renderer.setRenderTarget(null);
      await ready;
      // Drawn once unseen, so textures and the shadow map are in place before the door opens.
      await new Promise((done) => setTimeout(done, 60));
      b.render(s.scene, s.camera);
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
    if (on) {
      opener = document.activeElement;
      scroll.stop();
    }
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
    scroll.stop();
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
    // Things may have moved on while the room was loading.
    if (aboutOpen() || mode !== 'river' || hub.activeChapter !== ch) {
      enterBtn.textContent = 'Step inside';
      return;
    }
    scroll.stop();
    enterBtn.textContent = 'Step inside';
    mode = 'world';
    scroll.locked = true;
    $('[data-ui]').inert = true;
    body.classList.add('in-world');
    sheetBody.replaceChildren(sheetFor(ch));
    sheet.setAttribute('aria-label', ch.title);
    sheet.scrollTop = 0;
    $('[data-desk]').hidden = true;
    ratioNext = roomDpr();
    hub.doorway(ch, compositor.uniforms.uCentre.value);
    study.playIntro(ch, paused);
    // Look at something on the desk and the page beside it opens to match.
    study.onFocus = (id) => {
      $('[data-desk]').hidden = !id;
      sheetBody.replaceChildren(id ? detailFor(id, (to) => leaveWorld(() => travel(stopFor(to)))) : sheetFor(ch));
      sheet.scrollTop = 0;
    };
    body.classList.add('naming');
    setTimeout(() => body.classList.remove('naming'), 6500);
    gsap.killTweensOf(portal);
    gsap.to(portal, { v: 1, duration: paused ? 0.5 : 1.9, ease: 'power2.inOut' });
    opening3 = gsap.delayedCall(paused ? 0.3 : 1.55, () => {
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
        // Applied just before the next frame is drawn: resizing clears the canvas.
        ratioNext = dpr;
        quiet = 0;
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
  $('[data-desk]').addEventListener('click', () => {
    study.back();
    $('[data-leave]').focus({ preventScroll: true });
  });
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
    if (ch) stopFor.last = stopFor(ch);
    // A reload comes back to the same stretch of river.
    if (entered) history.replaceState(null, '', ch ? `#${ch.id}` : location.pathname + location.search);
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
        $('[data-now]').textContent = `${ch.title}, ${ch.when}. ${ch.line}`;
        enterBtn.hidden = !ch.enterable;
        if (!entering) enterBtn.textContent = 'Step inside';
        $('[data-ch-inside]').textContent = insideOf(ch);
        $('[data-ch-contact]').hidden = ch.enterable;
        card.classList.toggle('sea', !ch.enterable);
        products.hidden = ch.enterable;
        void card.offsetWidth;
        card.classList.remove('off');
      },
      card.hidden ? 0 : 320,
    );
  }
  /** Short hops are sailed. Long ones slip through a bank of mist instead of racing past everything. */
  const mist = compositor.uniforms.uMist;
  // Any new wish, a tap or a scroll, calls off a crossing that is still under way.
  function clearMist() {
    gsap.killTweensOf(mist);
    if (mist.value > 0) gsap.to(mist, { value: 0, duration: 0.6 });
  }
  scroll.onInput = () => mist.value > 0 && clearMist();
  function travel(to) {
    const far = to - scroll.p;
    clearMist();
    quiet = 0;
    if (calm || paused) return scroll.jump(to), hub.snap();
    if (Math.abs(far) < 0.3) return scroll.goTo(to, Math.min(9, Math.max(2.2, Math.abs(far) * 36)));
    const way = Math.sign(far);
    scroll.goTo(scroll.p + way * 0.03, 1.2, 'power1.in');
    gsap.to(mist, {
      value: 1,
      duration: 1.1,
      ease: 'sine.in',
      onComplete() {
        if (mode === 'river' && !aboutOpen()) {
          scroll.jump(to - way * 0.05);
          hub.snap();
          scroll.goTo(to, 2.8, 'power2.out');
        }
        gsap.to(mist, { value: 0, duration: 1.5, ease: 'sine.out' });
      },
    });
  }
  river.stops((ch) => {
    if (!entered || aboutOpen()) return;
    leaveWorld(() => travel(stopFor(ch)));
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

  const perf = { wait: 2.5, time: 0, frames: 0, slow: 0, fast: 0, worst: 0, best: 1, ceiling: maxDpr, before: 0, pixels: true, grass: 1, regrown: false };
  function adapt(dt) {
    if (mode !== 'river' || quiet > 60) return;
    // A gap this long is a tab switch or a one-off stall, not a slow device.
    if (dt > 0.25) {
      perf.time = perf.frames = perf.slow = 0;
      perf.wait = 1;
      return;
    }
    if ((perf.wait -= dt) > 0) return;
    perf.time += dt;
    perf.frames++;
    perf.worst = Math.max(perf.worst, dt);
    perf.best = Math.min(perf.best, dt);
    if (perf.time < 1.2) return;
    const fps = perf.frames / perf.time;
    // An even 30 a second is a battery saver at work, not a struggling device: leave the picture alone.
    const saver = fps > 28.5 && fps < 31.5 && perf.worst - perf.best < 0.008;
    perf.worst = 0;
    perf.best = 1;
    perf.time = perf.frames = 0;
    if (saver && !perf.before) return;
    if (perf.before) {
      // The last cut in resolution bought nothing, so pixels were not the problem: undo it and thin the grass.
      if (fps < perf.before * 1.06) {
        want = Math.min(maxDpr, want / 0.84);
        perf.ceiling = maxDpr;
        perf.pixels = false;
        hub.pipe.simplify();
        resize();
      }
      perf.before = 0;
    }
    perf.slow = fps < 50 ? perf.slow + 1 : 0;
    perf.fast = fps > 57 ? perf.fast + 1 : 0;
    if (perf.slow >= 2) {
      perf.slow = 0;
      perf.wait = 0.6;
      const sharp = dpr > 1.02;
      if (perf.pixels && (sharp || perf.grass <= 0.4) && dpr > 0.7) {
        perf.before = fps;
        // This size was too much once; come back to just under it at most.
        perf.ceiling = Math.min(perf.ceiling, dpr * 0.95);
        want = Math.max(0.7, dpr * 0.84);
        resize();
      } else if (perf.grass > 0.4) {
        perf.grass = Math.max(0.4, perf.grass - 0.3);
        hub.thinGrass(perf.grass);
      }
    } else if (perf.fast >= 3) {
      perf.fast = 0;
      if (want < perf.ceiling - 0.02) {
        want = Math.min(perf.ceiling, want * 1.1);
        resize();
      } else if (perf.grass < 1 && !perf.regrown) {
        // Tried once: if the device stumbles again, the thin grass stays.
        perf.regrown = true;
        perf.grass = 1;
        hub.thinGrass(1);
      }
    }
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
      hub.approach = inWorld && !paused ? portal.v : 0;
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
      if (opening.inert !== past) opening.inert = past;
      showChapter(entered && past ? hub.activeChapter : null);
      river.progress(scroll.p, past ? hub.activeChapter : null);
      audio.setPlace(scroll.p);
    }
    audio.setEnergy(Math.abs(scroll.vel), inWorld);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (lost || body.classList.contains('no-gl')) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    if (ratioNext) canvas(ratioNext);
    ratioNext = 0;
    // Before drawing: a resize clears the canvas, and must never be what the visitor sees.
    adapt((now - last) / 1000);
    last = now;
    if (!paused) clock += dt;
    // Paused and not travelling: the picture is finished, so the graphics card can rest.
    quiet = paused && mode === 'river' && entered && Math.abs(scroll.vel) < 1e-5 && !scroll.tween ? quiet + 1 : 0;
    if (quiet > 150) {
      scroll.update(dt);
      return;
    }
    draw(clock, dt);
  }

  /* ---------- Boot ---------- */

  hub.lift = 1;
  hub.update(0, 0, 0, still);
  await step('Letting the water in', 0.85);
  await hub.compile();
  draw(clock, 0);
  await step('The river is ready', 1);
  $('[data-loader]').classList.add('ready');
  if (import.meta.env.DEV) window.__river = { gsap, scroll, hub, compositor, enterWorld, leaveWorld, draw, renderer, quality, loadStudy, travel, get study() { return study; }, set entered(v) { entered = v; } };

  requestAnimationFrame((now) => {
    last = now;
    frame(now);
  });
  hub.sky.sharpen().then(() => (quiet = 0)).catch(() => {});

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
        if (target) travel(stopFor(target));
        if (!aboutOpen()) $('[data-opening] h1').focus({ preventScroll: true });
        // Phones fetch the room but only build it when the door is pressed: memory is short there.
        setTimeout(() => (quality.small ? Promise.all([import('./worlds/study.js'), import('./core/bloomPipe.js')]) : loadStudy()).catch(() => {}), 3500);
      });
    }),
  );
}
