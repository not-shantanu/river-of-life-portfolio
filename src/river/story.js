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
    line: 'Home. I finished school here, in science, before leaving for Pune.',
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
    line: 'I came to study mechanical engineering, joined the student design team, and was working as a designer before I graduated.',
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
    line: 'I designed Tiny Command, a tool for building automations, and tested its features with more than 500 potential users.',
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
    line: 'I lead design for content management and analytics at Highspot, now merging into Seismic, and designed AI that turns documents into audio.',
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
    line: 'Past the day job: three products and a company of my own.',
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
// and the colour it scatters back. Clear in the sun all the way, bluer towards the sea.
// Camera exposure and white balance (RGB) per chapter. One sunny day, so they stay close together.
export const EXPOSURES = [
  [1.32, 1.29, 1.25],
  [1.82, 1.78, 1.71],
  [1.8, 1.76, 1.69],
  [1.36, 1.33, 1.28],
  [1.18, 1.18, 1.18],
];

export const WATERS = [
  // Lagoon water: red goes first, green and blue carry far, so shallows are clear and depths turquoise.
  { ext: [0.4, 0.075, 0.07], scatter: [0.006, 0.07, 0.072] },
  { ext: [0.42, 0.075, 0.066], scatter: [0.006, 0.072, 0.076] },
  { ext: [0.42, 0.072, 0.058], scatter: [0.005, 0.072, 0.082] },
  { ext: [0.42, 0.07, 0.054], scatter: [0.005, 0.07, 0.085] },
  { ext: [0.4, 0.075, 0.05], scatter: [0.004, 0.06, 0.088] },
];
