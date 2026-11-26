import gsap from 'gsap';

// Continuous 0..1 river progress — slow travel, soft momentum, snap when near a chapter.
export function createRiverScroll({ snaps = [], snapRadius = 0.055 } = {}) {
  const s = { p: 0, vel: 0, locked: true, tween: null, max: 0.999 };

  const kill = () => {
    s.tween?.kill();
    s.tween = null;
  };

  const push = (v) => {
    if (s.locked) return;
    kill();
    s.vel += v;
  };

  window.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      // Slow, cinematic travel.
      push(e.deltaY * 0.00022 * (e.deltaMode === 1 ? 30 : 1));
    },
    { passive: false },
  );

  let touchY = null;
  window.addEventListener('touchstart', (e) => (touchY = e.touches[0].clientY), { passive: true });
  window.addEventListener(
    'touchmove',
    (e) => {
      if (touchY === null) return;
      const y = e.touches[0].clientY;
      push((touchY - y) * 0.0007);
      touchY = y;
    },
    { passive: true },
  );
  window.addEventListener('touchend', () => (touchY = null));

  window.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) push(0.035);
    if (['ArrowUp', 'PageUp'].includes(e.key)) push(-0.035);
  });

  s.goTo = (target, duration = 2.8) => {
    kill();
    s.vel = 0;
    s.tween = gsap.to(s, {
      p: Math.min(Math.max(target, 0), s.max),
      duration,
      ease: 'power2.inOut',
      onComplete: () => (s.tween = null),
    });
  };

  s.update = (dt) => {
    if (s.tween) return;
    s.p += s.vel * dt;
    // Stronger friction = settles sooner, feels heavier.
    s.vel *= Math.exp(-dt * 3.8);
    if (s.p < 0 || s.p > s.max) {
      s.p = Math.min(Math.max(s.p, 0), s.max);
      s.vel = 0;
    }

    let best = null;
    let bestD = Infinity;
    for (const t of snaps) {
      const d = Math.abs(s.p - t);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }

    // Very close → always pull in, even if still drifting a little.
    if (best !== null && bestD < 0.018 && bestD > 0.0015) {
      s.vel *= 0.85;
      if (Math.abs(s.vel) < 0.04) s.goTo(best, 0.9 + bestD * 18);
      return;
    }

    // Nearby + almost stopped → soft snap.
    if (Math.abs(s.vel) < 0.006) {
      s.vel = 0;
      if (best !== null && bestD < snapRadius && bestD > 0.003) s.goTo(best, 1.6);
    }
  };

  return s;
}
