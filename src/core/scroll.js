import gsap from 'gsap';

// Wheel and touch drive a velocity with frame-rate independent friction. When the camera comes
// to rest inside a transition, it eases to the nearer side so it never stops halfway.
export function createScroll(count, { transitionStart = 0.8 } = {}) {
  const max = count - 0.001;
  const s = { p: 0, vel: 0, locked: true, tween: null };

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
      push(e.deltaY * 0.0035 * (e.deltaMode === 1 ? 30 : 1));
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
      push((touchY - y) * 0.012);
      touchY = y;
    },
    { passive: true },
  );
  window.addEventListener('touchend', () => (touchY = null));

  window.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) push(0.5);
    if (['ArrowUp', 'PageUp'].includes(e.key)) push(-0.5);
  });

  s.goTo = (target, duration = 2) => {
    kill();
    s.vel = 0;
    s.tween = gsap.to(s, {
      p: Math.min(target, max),
      duration,
      ease: 'power3.inOut',
      onComplete: () => (s.tween = null),
    });
  };

  s.update = (dt) => {
    if (s.tween) return;
    s.p += s.vel * dt;
    s.vel *= Math.exp(-dt * 3.2);
    if (s.p < 0 || s.p > max) {
      s.p = Math.min(Math.max(s.p, 0), max);
      s.vel = 0;
    }
    if (Math.abs(s.vel) < 0.015) {
      s.vel = 0;
      const i = Math.floor(s.p);
      const local = s.p - i;
      if (i < count - 1 && local > transitionStart + 0.002) {
        s.goTo(local < (transitionStart + 1) / 2 ? i + transitionStart : i + 1, 1.6);
      }
    }
  };

  return s;
}
