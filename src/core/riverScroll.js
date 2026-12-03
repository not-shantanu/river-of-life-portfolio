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
      e.preventDefault();
      push(e.deltaY * 0.00006 * (e.deltaMode === 1 ? 30 : 1));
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
      push((touchY - y) * 0.00018);
      touchY = y;
    },
    { passive: true },
  );
  window.addEventListener('touchend', () => (touchY = null));

  window.addEventListener('keydown', (e) => {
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
