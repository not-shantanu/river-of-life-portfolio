// Generative ambience: brown-noise current, a slow shimmer layer, and birdsong in the town.
export function createAudio() {
  let ctx;
  let master;
  let low;
  let band;
  let world = 0;
  let enabled = false;
  let indoors = false;
  let chirpTimer;

  function noiseBuffer(brown) {
    const len = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.5;
      } else {
        data[i] = white;
      }
    }
    return buffer;
  }

  function loop(buffer, ...chain) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    chain.reduce((a, b) => (a.connect(b), b), src);
    src.start();
  }

  function build() {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 380;
    const lowGain = ctx.createGain();
    lowGain.gain.value = 0.9;
    loop(noiseBuffer(true), low, lowGain, master);

    band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 2200;
    band.Q.value = 0.8;
    const shimmer = ctx.createGain();
    shimmer.gain.value = 0.035;
    loop(noiseBuffer(false), band, shimmer, master);

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain).connect(shimmer.gain);
    lfo.start();
  }

  function chirp() {
    if (!enabled || indoors || world > 2) return;
    const notes = 2 + Math.floor(Math.random() * 3);
    let t = ctx.currentTime;
    for (let i = 0; i < notes; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const base = 2400 + Math.random() * 1400;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(base * 0.9, t + 0.12);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.025, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + 0.15);
      t += 0.12 + Math.random() * 0.08;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else if (enabled) ctx.resume();
  });

  return {
    get enabled() {
      return enabled;
    },
    toggle(force = !enabled) {
      if (!ctx) build();
      enabled = force;
      ctx.resume();
      master.gain.setTargetAtTime(enabled ? 0.32 : 0, ctx.currentTime, 0.6);
      clearInterval(chirpTimer);
      if (enabled) chirpTimer = setInterval(() => Math.random() < 0.45 && chirp(), 1800);
      return enabled;
    },
    setWorld(i) {
      world = i;
      if (!ctx) return;
      low.frequency.setTargetAtTime(i === 0 ? 380 : 950, ctx.currentTime, 1.2);
      band.frequency.setTargetAtTime(i === 0 ? 2200 : 1300, ctx.currentTime, 1.2);
    },
    /** `v` is travel speed; inside the study the river is a murmur through the window. */
    setEnergy(v, inside = false) {
      if (!ctx || !enabled) return;
      indoors = inside;
      master.gain.setTargetAtTime(inside ? 0.09 : 0.28 + Math.min(v * 12, 1) * 0.2, ctx.currentTime, 0.4);
    },
  };
}
