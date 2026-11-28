/**
 * River palette — one family for UI and 3D.
 *
 * Built like a plein-air / Ghibli color script: few roles, no extra hues.
 * Sky, warm light, two greens, earth, stone, water, one clay accent.
 * Chapters may shift value. They do not introduce new colors.
 */

export const PAL = {
  sky: '#8EADC2',
  horizon: '#E4C7A4',
  fog: '#D5D0C6',
  sun: '#E8C08A',
  hemiSky: '#D5E3EC',
  hemiGround: '#6A6848',
  grass: '#4E7340',
  grassLit: '#7C9A56',
  dry: '#B7A56A',
  sand: '#C9B48C',
  earth: '#A67C52',
  clay: '#B85A42',
  stone: '#8A847A',
  stoneDark: '#5C5854',
  plaster: '#E6DCC8',
  plasterDeep: '#D4C6AE',
  bark: '#6B5344',
  barkLight: '#8A7058',
  water: '#3E7A84',
  waterDeep: '#24525C',
  ink: '#2C3330',
  paper: '#F4F1EA',
  metal: '#8C9094',
  window: '#243038',
};

function parse(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Mix two #rrggbb colors. t = 0 keeps a, t = 1 is b. */
export function mixHex(a, b, t) {
  const A = parse(a);
  const B = parse(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Same hues along the river. Only value and a little water in the sky change. */
export function riverMood(t) {
  const u = Math.min(1, Math.max(0, t));
  return {
    skyTop: mixHex(PAL.sky, PAL.water, u * 0.35),
    horizon: mixHex(PAL.horizon, PAL.sun, u * 0.25),
    fog: mixHex(PAL.fog, PAL.hemiSky, u * 0.2),
    sun: mixHex(PAL.sun, PAL.horizon, u * 0.15),
    hemiSky: PAL.hemiSky,
    hemiGround: mixHex(PAL.hemiGround, PAL.grass, u * 0.2),
    grassA: mixHex(PAL.grass, '#000000', u * 0.08),
    grassB: PAL.grassLit,
    dry: PAL.dry,
    sand: mixHex(PAL.sand, PAL.earth, u * 0.15),
    rock: PAL.stone,
    water: mixHex(PAL.water, PAL.waterDeep, u * 0.25),
    waterDeep: PAL.waterDeep,
    tree: mixHex(PAL.grass, '#000000', 0.12 + u * 0.08),
  };
}
