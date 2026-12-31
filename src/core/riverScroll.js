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
    s.onInput?.();
    // Turning round takes effect at once instead of first using up the distance still owed.
    if (v * (s.target - s.p) < 0) s.target = s.p;
    s.target = clamp(s.target + v);
  };

  // Panels scroll themselves, but only while they have something to scroll; otherwise the river moves.
  const scrollsItself = (e) => {
    const box = e.target.closest?.('[data-scrolls]');
    return !!box && box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY);
  };

  window.addEventListener(
    'wheel',
    (e) => {
      // Ctrl and wheel, or a trackpad pinch, belongs to the browser's zoom.
      if (e.ctrlKey || scrollsItself(e)) return;
      e.preventDefault();
      push(e.deltaY * 0.00008 * (e.deltaMode === 1 ? 30 : 1));
    },
    { passive: false },
  );

  let held = 0;
  let top = 0.02;
  let before = 0;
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
      if (touchY === null || e.touches.length > 1 || scrollsItself(e)) return;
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
    // With Ctrl, Alt or Cmd the key belongs to the browser. A Mac never reports a key let go while Cmd
    // is down, so a boat already under way stops here too instead of sailing on by itself.
    if (e.ctrlKey || e.altKey || e.metaKey) {
      held = 0;
      return;
    }
    if (e.target.closest?.('button, a, input')) {
      if (e.key === ' ' || e.key === 'Enter') return;
    }
    // Shift and Space goes back, as on any page.
    const way = e.key === ' ' ? (e.shiftKey ? -1 : 1) : ['ArrowDown', 'PageDown'].includes(e.key) ? 1 : ['ArrowUp', 'PageUp'].includes(e.key) ? -1 : 0;
    if (!way || scrollsItself(e)) return;
    // The first press nudges; holding travels at one steady speed whatever the key repeat rate is.
    if (!e.repeat) push(way * 0.012);
    held = way;
  });
  window.addEventListener('keyup', () => (held = 0));
  window.addEventListener('blur', () => (held = 0));

  s.goTo = (target, duration = 2.8, ease = 'sine.inOut') => {
    kill();
    s.tween = gsap.to(s, {
      p: clamp(target),
      duration,
      ease,
      onUpdate: () => (s.target = s.p),
      onComplete: () => (s.tween = null),
    });
  };

  /** Stops where you are. */
  s.stop = () => {
    kill();
    held = 0;
    s.target = s.p;
  };

  /** Moves without travelling. */
  s.jump = (v) => {
    kill();
    s.p = s.target = before = clamp(v);
  };

  s.update = (dt) => {
    if (held) push(held * dt * 0.045);
    if (!s.tween) {
      // However hard the wheel is spun, the boat stays a boat.
      // The limit itself builds up over a moment, so setting off is gentle too.
      top += ((Math.abs(s.target - s.p) > 0.002 ? 0.045 : 0.02) - top) * (1 - Math.exp(-dt * 2.5));
      const most = top * dt;
      s.p += Math.max(-most, Math.min(most, (s.target - s.p) * (1 - Math.exp(-dt * 3))));
      s.target = Math.max(s.p - 0.065, Math.min(s.p + 0.065, s.target));
    }
    s.vel = dt > 0 ? (s.p - before) / dt : 0;
    before = s.p;
  };

  return s;
}
