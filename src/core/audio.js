// Generative ambience: the current, wind that comes in gusts, birdsong on land and surf by the sea.
export function createAudio() {
  let ctx;
  let master;
  let low;
  let band;
  let muffle;
  let surf;
  let place = -1;
  let world = 0;
  let enabled = false;
  let indoors = false;
  let chirpTimer;
  let restTimer;

  // Each layer loops at its own length, with the tail faded over the head, so no seam or pattern is heard.
  function noiseBuffer(brown, seconds) {
    const over = ctx.sampleRate / 2;
    const len = Math.round(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, len, ctx.sampleRate);
    // Left and right are different noise, which is what makes it sound wide instead of inside your head.
    for (let side = 0; side < 2; side++) {
      const data = new Float32Array(len + over);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = brown ? last * 3.5 : white;
      }
      for (let i = 0; i < over; i++) {
        const k = i / over;
        data[i] = data[i] * Math.sqrt(k) + data[len + i] * Math.sqrt(1 - k);
      }
      buffer.copyToChannel(data.subarray(0, len), side);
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
    // Walls: indoors only the low murmur comes through.
    muffle = ctx.createBiquadFilter();
    muffle.type = 'lowpass';
    muffle.frequency.value = 18000;
    master.connect(muffle).connect(ctx.destination);

    low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 380;
    const lowGain = ctx.createGain();
    lowGain.gain.value = 0.9;
    loop(noiseBuffer(true, 7.3), low, lowGain, master);

    band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 2200;
    band.Q.value = 0.8;
    const shimmer = ctx.createGain();
    shimmer.gain.value = 0.035;
    loop(noiseBuffer(false, 5.1), band, shimmer, master);

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain).connect(shimmer.gain);
    lfo.start();

    const swell = (rate, depth, target) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = rate;
      g.gain.value = depth;
      o.connect(g).connect(target);
      o.start();
    };
    // Wind: two slow swells that never line up, so gusts come and go.
    const wind = ctx.createBiquadFilter();
    wind.type = 'bandpass';
    wind.frequency.value = 520;
    wind.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.03;
    swell(0.071, 0.018, windGain.gain);
    swell(0.113, 0.012, windGain.gain);
    swell(0.05, 160, wind.frequency);
    loop(noiseBuffer(false, 9.7), wind, windGain, master);

    // Surf: long breaths of low, bright noise that fade in towards the ocean.
    const wash = ctx.createBiquadFilter();
    wash.type = 'lowpass';
    wash.frequency.value = 900;
    swell(0.12, 520, wash.frequency);
    const breath = ctx.createGain();
    breath.gain.value = 0.1;
    swell(0.12, 0.08, breath.gain);
    surf = ctx.createGain();
    surf.gain.value = 0;
    loop(noiseBuffer(false, 8.3), wash, breath, surf, master);
  }

  /** Some browsers have no sound to give. The river must still open, so that is an answer and not an error. */
  function ready() {
    if (ctx) return true;
    try {
      build();
      return true;
    } catch (e) {
      console.warn('No sound on this device:', e);
      ctx?.close().catch(() => {});
      ctx = undefined;
      return false;
    }
  }

  // A browser may refuse to start sound; the next press of the button asks again.
  const wake = () => ctx.resume().catch(() => {});

  function chirp() {
    if (!enabled || indoors || world > 2) return;
    const notes = 2 + Math.floor(Math.random() * 3);
    let t = ctx.currentTime;
    // Each bird sings from its own place on the banks.
    const from = ctx.createStereoPanner();
    from.pan.value = Math.random() * 1.6 - 0.8;
    from.connect(master);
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
      osc.connect(g).connect(from);
      osc.start(t);
      osc.stop(t + 0.15);
      t += 0.12 + Math.random() * 0.08;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else if (enabled) wake();
  });

  return {
    get enabled() {
      return enabled;
    },
    toggle(force = !enabled) {
      clearTimeout(restTimer);
      clearInterval(chirpTimer);
      // Nothing to switch off, or nothing to switch on.
      if (force ? !ready() : !ctx) return (enabled = false);
      enabled = force;
      if (enabled) wake();
      // Off means off: once it has faded, stop making sound nobody hears, which would drain the battery.
      else restTimer = setTimeout(() => ctx.suspend().catch(() => {}), 3000);
      master.gain.setTargetAtTime(enabled ? 0.32 : 0, ctx.currentTime, 0.6);
      if (enabled) chirpTimer = setInterval(() => Math.random() < 0.45 && chirp(), 1800);
      return enabled;
    },
    /** `p` is progress down the river, 0..1. */
    setPlace(p) {
      const at = Math.round(p * 40);
      if (!ctx || at === place) return;
      place = at;
      const i = (world = Math.min(3, Math.floor(p * 4)));
      surf.gain.setTargetAtTime(Math.min(1, Math.max(0, (p - 0.78) / 0.14)), ctx.currentTime, 1.5);
      low.frequency.setTargetAtTime(i === 0 ? 380 : 950, ctx.currentTime, 1.2);
      band.frequency.setTargetAtTime(i === 0 ? 2200 : 1300, ctx.currentTime, 1.2);
    },
    /** `v` is travel speed; inside the study the river is a murmur through the window. */
    setEnergy(v, inside = false) {
      if (!ctx || !enabled) return;
      if (indoors !== inside) muffle.frequency.setTargetAtTime(inside ? 650 : 18000, ctx.currentTime, 0.35);
      indoors = inside;
      master.gain.setTargetAtTime(inside ? 0.2 : 0.28 + Math.min(v * 12, 1) * 0.2, ctx.currentTime, 0.4);
    },
  };
}
