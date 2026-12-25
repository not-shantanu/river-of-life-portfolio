import { CHAPTERS, PROFILE } from './river/story.js';
import { riverX, LEN } from './river/land.js';

const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};

// How far before each landmark to stop, so all of it is in the picture. Tall, narrow screens see less
// to the sides and need to hang back further.
const LEAD = { childhood: [0.028, 0.06], pune: [0.03, 0.062], mumbai: [0.03, 0.07], hyderabad: [0.047, 0.127], ocean: [0, 0] };
export const stopFor = (ch) => {
  const [wide, tall] = LEAD[ch.id];
  const a = window.innerWidth / window.innerHeight;
  return Math.max(0, ch.t - (tall + (wide - tall) * Math.min(Math.max((a - 0.5) / 0.9, 0), 1)));
};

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
  document.querySelector('[data-load-bed]').setAttribute('d', pathTo(1));
  load.style.cssText = 'stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset .8s ease-out';
  const buttons = new Map();
  let box = { width: 1, height: 1 };
  let at = -1;
  return {
    loading: (v) => (load.style.strokeDashoffset = String(1 - v)),
    layout: () => {
      box = { width: svg.clientWidth, height: svg.clientHeight };
      buttons.forEach((b, ch) => {
        b.parentElement.style.left = `${stopFor(ch) * 100}%`;
        b.parentElement.style.setProperty('--y', `${(lineY(stopFor(ch)) / 60) * box.height}px`);
      });
      at = -1;
    },
    stops(onGo) {
      for (const ch of CHAPTERS) {
        const b = el('button', { textContent: ch.short ?? ch.title, onclick: () => onGo(ch) });
        b.setAttribute('aria-label', ch.title);
        const li = el('li', {}, b);
        const at = stopFor(ch);
        li.style.left = `${at * 100}%`;
        li.style.setProperty('--y', `${(lineY(at) / 60) * 34}px`);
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

function role({ title, org, years, note, highlights }, level = 'h3') {
  const dates = years.replace('—', 'to');
  const n = el('div', { className: 'role' }, el(level, { textContent: org }), el('div', { className: 'when' }, el('b', { textContent: title }), el('span', { textContent: dates })));
  if (note) n.append(el('p', { textContent: note }));
  if (highlights) n.append(el('ul', {}, ...highlights.map((h) => el('li', { textContent: h }))));
  return n;
}

const study = ({ school, degree, years }) => ({ title: degree.replace(' — ', ', '), org: school, years });
const rolesIn = (place) => PROFILE.experience.filter((e) => e.place === place && e.org !== 'Netnimbus Technologies');
const studiesIn = (place) => PROFILE.education.filter((e) => e.place === place).map(study);
const company = PROFILE.experience.find((e) => e.org === 'Netnimbus Technologies');
const entries = (city, level) => [...rolesIn(city), ...studiesIn(city)].map((e) => role(e, level));

export function sheetFor(ch) {
  const f = document.createDocumentFragment();
  const native = el('p', { className: 'native', textContent: ch.native });
  native.lang = 'mr';
  f.append(el('h2', { textContent: ch.title }), native, el('p', { className: 'lived', textContent: ch.when }), ...entries(ch.city, 'h3'));
  return f;
}

export function fillAbout(root) {
  root.replaceChildren();
  for (const ch of [...CHAPTERS].reverse()) if (ch.city) root.append(el('h3', { textContent: ch.title }), ...entries(ch.city, 'h4'));
  root.append(
    el('h3', { textContent: 'My company' }),
    role(company, 'h4'),
    el('h3', { textContent: 'Things I build and ship myself' }),
    ...PROFILE.projects.filter((p) => p.name !== 'Netnimbus').map((p) => el('div', { className: 'role' }, el('h4', {}, el('a', { href: p.url, target: '_blank', rel: 'noopener', textContent: p.name })), el('p', { textContent: p.note }))),
  );
}

/** What waits behind "Step inside", in one line. */
export const insideOf = (ch) => (ch.city ? [...new Set([...rolesIn(ch.city), ...studiesIn(ch.city)].map((e) => e.org.replace(/^.*\((.*)\)$/, '$1')))].slice(0, 2).join(', ') : '');

export function fillProducts(root) {
  const short = {
    SearchQuik: 'Find files by what is inside them',
    Gridport: 'Bring CSV data into Figma',
    'Reapply.today': 'Job emails and résumés that get read',
    Netnimbus: 'The company I founded in 2023',
  };
  root.append(...PROFILE.projects.map((p) => el('li', {}, el('a', { href: p.url, target: '_blank', rel: 'noopener' }, el('b', { textContent: p.name }), el('span', { textContent: short[p.name] ?? '' })))));
}
