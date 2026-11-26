// Hybrid map: place-chapters on the river. Personal / work live as docks inside each world.
// Lines marked TODO wait for Shantanu's real memories.

export const CHAPTERS = [
  {
    id: 'childhood',
    t: 0.08,
    numeral: '01',
    title: 'Childhood',
    event: 'Where the river starts',
    place: 'Hometown', // TODO: real town name
    years: '19XX — 20XX', // TODO
    line: 'A house by the hills. Notebooks fuller than homework.',
    side: 1,
    world: 'childhood',
    docks: [
      { id: 'personal', label: 'HOME', hint: 'The house, the street, the people' },
      { id: 'work', label: 'FIRST MARKS', hint: 'Drawing in the margins' },
    ],
  },
  {
    id: 'pune',
    t: 0.34,
    numeral: '02',
    title: 'Pune',
    event: 'Leaving home · learning hard',
    place: 'Pune',
    years: '20XX — 20XX', // TODO
    line: 'Monsoon, red earth, and more rocks than expected.',
    side: -1,
    world: 'pune',
    docks: [
      { id: 'personal', label: 'ROOMS', hint: 'Friends, nights, independence' },
      { id: 'work', label: 'CRAFT', hint: 'When design started to hurt in a good way' },
    ],
  },
  {
    id: 'mumbai',
    t: 0.62,
    numeral: '03',
    title: 'Mumbai',
    event: 'Tide and pressure',
    place: 'Mumbai',
    years: '20XX — 20XX', // TODO
    line: 'The river met the tide and learned to move fast.',
    side: 1,
    world: 'mumbai',
    docks: [
      { id: 'personal', label: 'CITY', hint: 'Crowds, trains, the long walk home' },
      { id: 'work', label: 'STUDIO', hint: 'First real work under real light' },
    ],
  },
  {
    id: 'hyderabad',
    t: 0.88,
    numeral: '04',
    title: 'Hyderabad',
    event: 'Now · warmer light',
    place: 'Hyderabad',
    years: '20XX — now', // TODO
    line: 'Slower water. Clearer craft. Still flowing.',
    side: -1,
    world: 'hyderabad',
    docks: [
      { id: 'personal', label: 'LIFE', hint: 'What home means now' },
      { id: 'work', label: 'PRACTICE', hint: 'The work that carries my name' },
    ],
  },
];

// Mood per chapter: sky, light, fog, and the colours the land is painted with.
export const MOODS = [
  {
    // Childhood — soft morning hills
    skyTop: '#7fa9c9',
    horizon: '#f3d2b0',
    fog: '#d9d6cc',
    sun: '#ffd7a6',
    sunI: 2.4,
    hemiSky: '#cfe0ee',
    hemiGround: '#6f6a4c',
    hemiI: 1.0,
    sunDir: [-0.55, 0.32, -0.75],
    grassA: '#4e7f35',
    grassB: '#93b04c',
    dry: '#b9ac63',
    sand: '#cbb58c',
    rock: '#8a857a',
    water: '#3f7f8a',
    waterDeep: '#1d4b5c',
    tree: '#3f6f2f',
  },
  {
    // Pune — monsoon grey-green, red earth
    skyTop: '#6e7c86',
    horizon: '#b9c4bf',
    fog: '#a9b5b0',
    sun: '#e8eef0',
    sunI: 1.55,
    hemiSky: '#c3cfcf',
    hemiGround: '#4d5536',
    hemiI: 1.25,
    sunDir: [-0.2, 0.7, -0.4],
    grassA: '#2f6e34',
    grassB: '#6ea343',
    dry: '#7d8a45',
    sand: '#a5583a',
    rock: '#6c6762',
    water: '#5d7f78',
    waterDeep: '#2d4c4c',
    tree: '#285c2c',
  },
  {
    // Mumbai — warm evening, readable sky (no crushed navy dome)
    skyTop: '#5a6f9a',
    horizon: '#f0b68a',
    fog: '#c9b4a8',
    sun: '#ffb07a',
    sunI: 2.5,
    hemiSky: '#b7c4e0',
    hemiGround: '#5a4e3c',
    hemiI: 1.0,
    sunDir: [0.45, 0.42, -0.7],
    grassA: '#3f6a3c',
    grassB: '#8e9c50',
    dry: '#a4925a',
    sand: '#b8a17f',
    rock: '#7a716c',
    water: '#4b6f8f',
    waterDeep: '#22365a',
    tree: '#2f5532',
  },
  {
    // Hyderabad — warm late-day delta light
    skyTop: '#6886b8',
    horizon: '#ffd08c',
    fog: '#e8cfa6',
    sun: '#ffc36e',
    sunI: 2.85,
    hemiSky: '#efe0c6',
    hemiGround: '#6e5c3e',
    hemiI: 0.95,
    sunDir: [-0.7, 0.2, -0.62],
    grassA: '#6f8a3a',
    grassB: '#cdb75a',
    dry: '#d6b46a',
    sand: '#d9bf94',
    rock: '#b39a7e',
    water: '#4a8a96',
    waterDeep: '#214f63',
    tree: '#4f6b30',
  },
];
