import { CHAPTERS, PROFILE } from './river/story.js';
import { riverX, LEN } from './river/land.js';

const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};

/** Where to stop so a chapter's landmark is well framed rather than already passing by. */
export const stopFor = (ch) => Math.max(0, ch.t - (ch.id === 'ocean' ? 0 : 0.022));

/* ---------- The river as a line ---------- */

const N = 160;
const pathTo = (end) => {
  let d = '';
  const n = Math.max(1, Math.round(N * end));
  for (let i = 0; i <= n; i++) d += `${i ? 'L' : 'M'}${((i / n) * end * 1000).toFixed(1)} ${lineY((i / n) * end).toFixed(1)}`;
  return d;
};
const lineY = (t) => 30 + riverX(-t * LEN) * 0.62;

export function drawRiver() {
  const nav = document.querySelector('.river-nav');
  const svg = nav.querySelector('svg');
  const done = nav.querySelector('[data-river-done]');
  const here = nav.querySelector('[data-here]');
  const list = nav.querySelector('[data-stops]');
  const load = document.querySelector('[data-load-line]');
  nav.querySelector('[data-river-line]').setAttribute('d', pathTo(1));
  load.setAttribute('d', pathTo(1));
  load.style.cssText = 'stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset .8s ease-out';
  const buttons = new Map();
  let box = { width: 1, height: 1 };
  let at = -1;
  return {
    loading: (v) => (load.style.strokeDashoffset = String(1 - v)),
    layout: () => {
      box = { width: svg.clientWidth, height: svg.clientHeight };
      at = -1;
    },
    stops(onGo) {
      for (const ch of CHAPTERS) {
        const b = el('button', { textContent: ch.short ?? ch.title, onclick: () => onGo(ch) });
        b.setAttribute('aria-label', ch.title);
        const li = el('li', {}, b);
        li.style.left = `${ch.t * 100}%`;
        list.append(li);
        buttons.set(ch, b);
      }
    },
    progress(t, active) {
      if (Math.abs(t - at) < 0.0004) return;
      at = t;
      done.setAttribute('d', pathTo(Math.max(t, 0.001)));
      here.style.transform = `translate(${t * box.width}px, ${(lineY(t) / 60) * box.height}px)`;
      buttons.forEach((b, ch) => b.setAttribute('aria-current', String(ch === active)));
    },
  };
}

/* ---------- Words ---------- */

function role({ title, org, years, note, highlights }) {
  const n = el('div', { className: 'role' }, el('h3', { textContent: `${title}, ${org}` }), el('div', { className: 'when', textContent: years.replace('—', 'to') }));
  if (note) n.append(el('p', { textContent: note }));
  if (highlights) n.append(el('ul', {}, ...highlights.map((h) => el('li', { textContent: h }))));
  return n;
}

const study = ({ school, degree, years }) => role({ title: degree.replace(' — ', ', '), org: school, years });
const rolesIn = (place) => PROFILE.experience.filter((e) => e.place === place && e.org !== 'Netnimbus Technologies').map(role);
const studiesIn = (place) => PROFILE.education.filter((e) => e.place === place).map(study);

export function sheetFor(ch) {
  const f = document.createDocumentFragment();
  const native = el('p', { className: 'native', textContent: ch.native });
  native.lang = 'mr';
  f.append(el('h2', { textContent: ch.title }), native, el('p', { className: 'intro', textContent: ch.line }), ...rolesIn(ch.city), ...studiesIn(ch.city));
  return f;
}

export function fillAbout(root) {
  for (const ch of [...CHAPTERS].reverse()) {
    if (ch.id === 'ocean') continue;
    root.append(el('h4', { textContent: ch.title }), ...rolesIn(ch.city), ...studiesIn(ch.city));
  }
  root.prepend(
    el('h4', { textContent: 'Things I ship myself' }),
    ...PROFILE.projects.map((p) => el('div', { className: 'role' }, el('h3', {}, el('a', { href: p.url, target: '_blank', rel: 'noopener', textContent: p.name })), el('p', { textContent: p.note }))),
  );
}

export function fillProducts(root) {
  const short = {
    SearchQuik: 'Find files on Windows by what is inside them',
    Gridport: 'Bring CSV data into Figma',
    'Reapply.today': 'Personal job emails and ATS résumés',
    Netnimbus: 'AI data licensing',
  };
  root.append(...PROFILE.projects.map((p) => el('li', {}, el('a', { href: p.url, target: '_blank', rel: 'noopener' }, el('b', { textContent: p.name }), el('span', { textContent: short[p.name] ?? '' })))));
}
