import { PROFILE } from './profile.js';

// Hybrid map: place-chapters on the river. Personal / work live as docks inside each world.
// Copy verified against Shantanu Khoraskar's public profile (LinkedIn / The Org / Netnimbus / Dribbble).

export const CHAPTERS = [
  {
    id: 'childhood',
    t: 0.08,
    numeral: '01',
    title: 'Nanded',
    event: 'Where the river starts',
    place: 'Nanded, Maharashtra',
    years: '— 2019',
    native: 'नांदेड',
    city: 'Nanded',
    when: 'Until 2019',
    line: 'Where the river starts: school years, science notebooks, and the first marks before Pune.',
    side: 1,
    world: 'childhood',
    enterable: true,
    docks: [
      { id: 'personal', label: 'HOME', hint: 'Nanded — hills, school years, the house that started it' },
      { id: 'work', label: 'FIRST MARKS', hint: 'Drawing, design curiosity, MESA seeds' },
    ],
  },
  {
    id: 'pune',
    t: 0.3,
    numeral: '02',
    title: 'Pune',
    event: 'VIIT · craft · studios',
    place: 'Pune',
    years: '2019 — 2024',
    native: 'पुणे',
    city: 'Pune',
    when: '2019 to 2024',
    line: 'Mechanical engineering at VIIT by day. Epsilon, Cling and Studio Vitamin D, where design became the job.',
    side: -1,
    world: 'pune',
    enterable: true,
    docks: [
      { id: 'personal', label: 'CAMPUS', hint: 'VIIT · MESA-VIT · monsoon independence' },
      {
        id: 'work',
        label: 'STUDIOS',
        hint: 'Epsilon → Cling → Vitamin D — UI, visual, e-learning, CRM systems',
      },
    ],
  },
  {
    id: 'mumbai',
    t: 0.52,
    numeral: '03',
    title: 'Mumbai',
    event: 'Instinct · Tiny Command',
    place: 'Mumbai',
    years: '2024 — 2025',
    native: 'मुंबई',
    city: 'Mumbai',
    when: '2024 to 2025',
    line: 'Tiny Command at Instinct Innovations: node-based automation, 15+ features, 500+ testers, and a design pod to mentor.',
    side: 1,
    world: 'mumbai',
    enterable: true,
    docks: [
      { id: 'personal', label: 'CITY', hint: 'Crowds, pace, three months before Hyderabad' },
      {
        id: 'work',
        label: 'TINY COMMAND',
        hint: 'Forms · Workflows · Tables — AI prototyping at Instinct Innovations',
      },
    ],
  },
  {
    id: 'hyderabad',
    t: 0.72,
    numeral: '04',
    title: 'Hyderabad',
    event: 'Highspot → Seismic',
    place: 'Hyderabad',
    years: '2025 — now',
    native: 'हैदराबाद',
    city: 'Hyderabad',
    when: '2025 to now',
    line: 'Highspot, then Seismic. Content, analytics, AI that turns documents into audio, and a global design system.',
    side: -1,
    world: 'hyderabad',
    enterable: true,
    docks: [
      { id: 'personal', label: 'NOW', hint: 'Home base after Mumbai — warmer light, clearer craft' },
      {
        id: 'work',
        label: 'SEISMIC',
        hint: 'CMS · Analytics · AI content → audio · Salesforce / Teams / Outlook / Gmail',
      },
      {
        id: 'maker',
        label: 'MAKER',
        hint: 'SearchQuik + Figma plugins shipping beside the day job',
      },
    ],
  },
  {
    id: 'ocean',
    t: 0.94,
    numeral: '05',
    title: 'The Ocean',
    short: 'Ocean',
    event: 'Things I ship myself',
    place: 'Open water',
    years: '—',
    native: 'समुद्र',
    city: '',
    when: 'Open water',
    line: 'Everything I ship with my own name on it.',
    side: 1,
    world: null,
    enterable: false,
    docks: [
      {
        id: 'searchquik',
        label: 'SEARCHQUIK',
        hint: 'searchquik.com — find files by what’s inside (Windows · Alt+Space)',
      },
      {
        id: 'plugins',
        label: 'PLUGINS',
        hint: 'Gridport — CSV → Figma Community plugin',
      },
      { id: 'reapply', label: 'REAPPLY', hint: 'reapply.today — AI job emails & ATS resumes' },
      { id: 'netnimbus', label: 'NETNIMBUS', hint: 'Founder & CEO — AI data licensing' },
    ],
  },
];

export { PROFILE };

// Ground and foliage colours for each chapter. Sun, sky and haze come from the baked skies.
export const MOODS = [
  { grassA: '#5b6a30', grassB: '#87873f', dry: '#a8945a', sand: '#a88f6a', rock: '#7b7268', tree: '#4c5a30' },
  { grassA: '#456026', grassB: '#6b7f35', dry: '#7f8045', sand: '#8a6a50', rock: '#6a625b', tree: '#3a5426' },
  { grassA: '#56682f', grassB: '#80853f', dry: '#a08d55', sand: '#ab9571', rock: '#7a7067', tree: '#465a2e' },
  { grassA: '#6d6c33', grassB: '#968a45', dry: '#b39a5c', sand: '#b59a70', rock: '#86796b', tree: '#565a2d' },
  { grassA: '#6f7038', grassB: '#9a8f50', dry: '#b9a267', sand: '#c4aa80', rock: '#77706a', tree: '#58602f' },
];

// What the river is like to look into at each chapter: how fast light dies in it (per metre, RGB)
// and the colour it scatters back. A clear spring, a silty monsoon flood, a city creek, then sea.
// Camera exposure and white balance (RGB) per chapter: opened up under the monsoon cloud, stopped down for the sunset.
export const EXPOSURES = [
  [1.05, 1.05, 1.05],
  [2.5, 2.25, 1.92],
  [2.12, 2.0, 1.84],
  [1.38, 1.35, 1.29],
  [1.0, 1.0, 1.0],
];

export const WATERS = [
  { ext: [1.05, 0.5, 0.62], scatter: [0.02, 0.045, 0.036] },
  { ext: [1.0, 0.85, 1.35], scatter: [0.07, 0.066, 0.04] },
  { ext: [1.1, 0.68, 0.85], scatter: [0.028, 0.05, 0.043] },
  { ext: [1.05, 0.6, 0.72], scatter: [0.027, 0.046, 0.036] },
  { ext: [0.75, 0.2, 0.17], scatter: [0.01, 0.042, 0.055] },
];
