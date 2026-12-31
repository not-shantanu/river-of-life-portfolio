// Usage: node --test scripts/scroll.test.mjs   (also the first part of npm test; takes under a second)
// Runs the real travel controls from src/core/riverScroll.js against a stand-in window, one frame at a time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRiverScroll } from '../src/core/riverScroll.js';

const FRAME = 1 / 60;

/** A boat in the middle of the river, with a keyboard to press. */
function river() {
  globalThis.window = new EventTarget();
  const scroll = createRiverScroll();
  scroll.locked = false;
  scroll.jump(0.5);
  const send = (type, key, more) => window.dispatchEvent(Object.assign(new Event(type), { key }, more));
  return {
    scroll,
    down: (key, more) => send('keydown', key, more),
    up: (key, more) => send('keyup', key, more),
    sail: (seconds) => {
      for (let i = 0; i < seconds / FRAME; i++) scroll.update(FRAME);
      return scroll.p;
    },
  };
}

test('down, Page Down and Space go on; up and Page Up go back', () => {
  for (const [key, way] of [['ArrowDown', 1], ['PageDown', 1], [' ', 1], ['ArrowUp', -1], ['PageUp', -1]]) {
    const r = river();
    r.down(key);
    r.up(key);
    assert.equal(Math.sign(r.sail(2) - 0.5), way, `key "${key}"`);
  }
});

test('Shift and Space goes back, as on any page', () => {
  const r = river();
  r.down(' ', { shiftKey: true });
  r.up(' ', { shiftKey: true });
  assert.ok(r.sail(2) < 0.5);
});

test('holding a key keeps sailing and letting go stops', () => {
  const r = river();
  r.down('ArrowDown');
  const early = r.sail(1);
  const later = r.sail(1);
  assert.ok(later > early);
  r.up('ArrowDown');
  const settled = r.sail(4);
  assert.ok(Math.abs(r.sail(1) - settled) < 1e-4);
});

test('browser shortcuts do not move the boat', () => {
  for (const mod of ['ctrlKey', 'metaKey', 'altKey']) {
    const r = river();
    r.down('ArrowDown', { [mod]: true });
    assert.equal(r.sail(2), 0.5, mod);
  }
});

test('Cmd pressed while an arrow is held stops the boat, though a Mac never reports the arrow let go', () => {
  const r = river();
  r.down('ArrowDown');
  r.sail(1);
  r.down('Meta', { metaKey: true });
  const settled = r.sail(4);
  assert.ok(Math.abs(r.sail(1) - settled) < 1e-4);
});

test('keys do nothing while a panel has locked the river', () => {
  const r = river();
  r.scroll.locked = true;
  r.down('ArrowDown');
  assert.equal(r.sail(1), 0.5);
});
