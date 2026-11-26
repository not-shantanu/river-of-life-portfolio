import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';
import Lenis from 'lenis';
import { initRiver } from './demos/river.js';
import { initGlass } from './demos/glass.js';
import { initMorph } from './demos/morph.js';
import { initConfluence, initTopography, initInk } from './demos/shaders.js';

gsap.registerPlugin(ScrollTrigger, SplitText, ScrambleTextPlugin);

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!reduceMotion) {
  const lenis = new Lenis({ lerp: 0.085 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  document.querySelectorAll('a[href^="#"]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      lenis.scrollTo(a.getAttribute('href'), { duration: 1.6 });
    }),
  );
}

/* ---------- Hero river ---------- */

const chapters = [
  ['Source', 'Where I was born. The first sounds, the first light.'],
  ['Stream', 'Childhood. Small, fast, curious water.'],
  ['Tributaries', 'The people, places and stories that joined my flow.'],
  ['Rapids', 'The hard years. Turbulence that carved the banks.'],
  ['Confluence', 'Where design and I became one current.'],
  ['Delta', 'What I do now. Many channels, one source.'],
  ['Ocean', "Where I'm heading. Open water."],
];

const river = initRiver(document.querySelector('#river'));
const rail = document.querySelector('.chapter-rail');
rail.innerHTML = chapters.map(([name], i) => `<li><span>0${i + 1}</span>${name}</li>`).join('');
const railItems = [...rail.children];
const chapterEl = document.querySelector('.chapter');
const chapterNum = chapterEl.querySelector('.chapter-num');
const chapterName = chapterEl.querySelector('.chapter-name');
const chapterDesc = chapterEl.querySelector('.chapter-desc');
let activeChapter = -1;
let chapterSplit;

function showChapter(i) {
  if (i === activeChapter) return;
  activeChapter = i;
  railItems.forEach((li, j) => li.classList.toggle('active', j === i));
  if (i < 0) {
    gsap.to(chapterEl, { autoAlpha: 0, duration: 0.4 });
    return;
  }
  chapterSplit?.revert();
  chapterNum.textContent = `Chapter 0${i + 1} / 07`;
  chapterName.textContent = chapters[i][0];
  chapterDesc.textContent = chapters[i][1];
  chapterSplit = SplitText.create(chapterName, { type: 'chars', mask: 'chars' });
  gsap.set(chapterEl, { autoAlpha: 1 });
  gsap.from(chapterSplit.chars, { yPercent: 110, duration: 0.9, ease: 'expo.out', stagger: 0.03 });
  gsap.fromTo(chapterDesc, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.8, delay: 0.15, ease: 'power3.out' });
}

ScrollTrigger.create({
  trigger: '.hero',
  start: 'top top',
  end: 'bottom bottom',
  scrub: true,
  onUpdate(self) {
    const p = self.progress;
    river.setProgress(p);
    showChapter(p < 0.04 ? -1 : Math.min(6, Math.floor(((p - 0.04) / 0.96) * 7)));
  },
});

gsap.to('.hero-intro, .scroll-hint', {
  autoAlpha: 0,
  y: -40,
  ease: 'none',
  scrollTrigger: { trigger: '.hero', start: 'top top', end: '+=420', scrub: true },
});

SplitText.create('.hero-title', {
  type: 'lines',
  mask: 'lines',
  autoSplit: true,
  onSplit: (self) => gsap.from(self.lines, { yPercent: 110, duration: 1.4, ease: 'expo.out', stagger: 0.12, delay: 0.2 }),
});
gsap.from('.hero-intro .eyebrow, .hero-intro .lede, .chapter-rail, .scroll-hint', {
  autoAlpha: 0,
  y: 16,
  duration: 1.2,
  delay: 0.6,
  stagger: 0.1,
  ease: 'power3.out',
});

/* ---------- Demos ---------- */

initGlass(document.querySelector('#glass'));
initConfluence(document.querySelector('#confluence'));
initTopography(document.querySelector('#topo'));
initInk(document.querySelector('#ink'));

const morphLabels = ['Seed — where it began', 'Home — the house I grew up in', 'Pencil — the first drawings', 'Screen — design becomes work', 'Ocean — what comes next'];
const morphLabel = document.querySelector('.morph-label');
initMorph(document.querySelector('#morph'), {
  onChange: (i) => gsap.to(morphLabel, { duration: 1.2, scrambleText: { text: morphLabels[i], chars: 'lowerCase', speed: 0.6 } }),
});

/* ---------- Kinetic type ---------- */

document.querySelectorAll('.kinetic-line').forEach((line, i) => {
  const split = SplitText.create(line, { type: 'chars' });
  gsap.to(split.chars, {
    yPercent: -18,
    rotate: i ? -3 : 3,
    duration: 1.4,
    ease: 'sine.inOut',
    stagger: { each: 0.06, repeat: -1, yoyo: true },
  });
});

const roles = ['designer', 'storyteller', 'builder', 'river'];
let roleIndex = 0;
const scramble = document.querySelector('.scramble');
const roleTimer = gsap.timeline({ repeat: -1, paused: true }).to({}, {
  duration: 2.4,
  onComplete: () => {
    roleIndex = (roleIndex + 1) % roles.length;
    gsap.to(scramble, { duration: 1, scrambleText: { text: roles[roleIndex], chars: 'upperAndLowerCase', speed: 0.5 } });
  },
});
ScrollTrigger.create({
  trigger: '.kinetic',
  start: 'top bottom',
  end: 'bottom top',
  onToggle: (self) => (self.isActive ? roleTimer.play() : roleTimer.pause()),
});

/* ---------- Section reveals ---------- */

document.querySelectorAll('.split').forEach((el) => {
  SplitText.create(el, {
    type: 'lines',
    mask: 'lines',
    autoSplit: true,
    onSplit: (self) =>
      gsap.from(self.lines, {
        yPercent: 110,
        duration: 1.2,
        ease: 'expo.out',
        stagger: 0.1,
        scrollTrigger: { trigger: el, start: 'top 85%' },
      }),
  });
});

ScrollTrigger.batch('[data-reveal]', {
  start: 'top 88%',
  once: true,
  onEnter: (els) => gsap.to(els, { autoAlpha: 1, y: 0, duration: 1.1, ease: 'power3.out', stagger: 0.08 }),
});

/* ---------- Picks ---------- */

const STORE = 'river-taste-picks';
const picks = JSON.parse(localStorage.getItem(STORE) || '{}');
const groups = [...document.querySelectorAll('[data-pick]')];
const titles = Object.fromEntries(groups.map((g) => [g.dataset.pick, g.dataset.title]));

function renderPicks() {
  localStorage.setItem(STORE, JSON.stringify(picks));
  groups.forEach((g) =>
    g.querySelectorAll('button').forEach((b) => b.classList.toggle('on', picks[g.dataset.pick] === b.dataset.v)),
  );
  document.querySelectorAll('[data-list]').forEach((ul) => {
    const items = Object.entries(picks).filter(([, v]) => v === ul.dataset.list);
    ul.innerHTML = items.length
      ? items.map(([id]) => `<li>${titles[id] ?? id}</li>`).join('')
      : '<li class="empty">Nothing yet</li>';
  });
  document.querySelector('.pick-count').textContent = Object.keys(picks).length;
}

groups.forEach((g) =>
  g.querySelectorAll('button').forEach((b) =>
    b.addEventListener('click', () => {
      const id = g.dataset.pick;
      if (picks[id] === b.dataset.v) delete picks[id];
      else picks[id] = b.dataset.v;
      renderPicks();
    }),
  ),
);

document.querySelector('.copy-picks').addEventListener('click', async () => {
  const section = (v) => {
    const items = Object.entries(picks).filter(([, x]) => x === v).map(([id]) => `- ${titles[id] ?? id}`);
    return `${v.toUpperCase()}\n${items.length ? items.join('\n') : '- (none)'}`;
  };
  const text = `River of Life taste board picks\n\n${['keep', 'maybe', 'drop'].map(section).join('\n\n')}`;
  const status = document.querySelector('.copy-status');
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = 'Copied. Paste it into a new chat.';
  } catch {
    status.textContent = 'Clipboard blocked, so select the lists above manually.';
  }
});

document.querySelector('.reset-picks').addEventListener('click', () => {
  Object.keys(picks).forEach((k) => delete picks[k]);
  renderPicks();
});

renderPicks();
