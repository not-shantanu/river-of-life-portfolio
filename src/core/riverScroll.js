import gsap from 'gsap';

// Continuous 0..1 river progress. Input moves a target; progress eases towards it every frame,
// so travel stays smooth whatever the wheel, trackpad or frame rate does.
export function createRiverScroll() {
  const s = { p: 0, target: 0, vel: 0, locked: true, tween: null, max: 0.999 };
  const clamp = (v) => Math.min(Math.max(v, 0), s.max);

  const kill = () => {
    s.tween?.kill();
    s.tween = null;
  };

  const push = (v) => {
    if (s.locked) return;
    kill();
    s.target = clamp(s.target + v);
  };

  window.addEventListener(
    'wheel',
    (e) => {
      if (e.target.closest?.('[data-scrolls]')) return;
      e.preventDefault();
      push(e.deltaY * 0.00008 * (e.deltaMode === 1 ? 30 : 1));
    },
    { passive: false },
  );

  let touchY = null;
  let trail = [];
  window.addEventListener(
    'touchstart',
    (e) => {
      touchY = e.touches[0].clientY;
      trail = [];
    },
    { passive: true },
  );
  window.addEventListener(
    'touchmove',
    (e) => {
      if (touchY === null || e.target.closest?.('[data-scrolls]')) return;
      const y = e.touches[0].clientY;
      push((touchY - y) * 0.00026);
      touchY = y;
      trail.push([performance.now(), y]);
      if (trail.length > 12) trail.shift();
    },
    { passive: true },
  );
  window.addEventListener('touchend', () => {
    touchY = null;
    // Let go mid-swipe and the boat keeps gliding, by real finger speed; hold still first and it stops.
    const now = performance.now();
    const recent = trail.filter(([t]) => now - t < 90);
    if (recent.length < 2 || now - recent.at(-1)[0] > 60) return;
    const [t0, y0] = recent[0];
    const [t1, y1] = recent.at(-1);
    const speed = (y0 - y1) / Math.max(t1 - t0, 8);
    push(Math.max(-0.07, Math.min(0.07, speed * 0.00026 * 130)));
  });
  window.addEventListener('touchcancel', () => (touchY = null));

  window.addEventListener('keydown', (e) => {
    if (e.target.closest?.('button, a, input')) {
      if (e.key === ' ' || e.key === 'Enter') return;
    }
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) push(0.012);
    if (['ArrowUp', 'PageUp'].includes(e.key)) push(-0.012);
  });

  s.goTo = (target, duration = 2.8) => {
    kill();
    s.tween = gsap.to(s, {
      p: clamp(target),
      duration,
      ease: 'power2.inOut',
      onUpdate: () => (s.target = s.p),
      onComplete: () => (s.tween = null),
    });
  };

  s.update = (dt) => {
    const prev = s.p;
    if (!s.tween) s.p += (s.target - s.p) * (1 - Math.exp(-dt * 3));
    s.vel = dt > 0 ? (s.p - prev) / dt : 0;
  };

  return s;
}
