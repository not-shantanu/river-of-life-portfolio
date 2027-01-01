// Usage: node --test scripts/audio.test.mjs   (also the first part of npm test; takes under a second)
// Runs the real sound switch from src/core/audio.js against a stand-in for the browser's audio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../src/core/audio.js';

const set = function (v) { this.value = v; };
const param = () => ({ value: 0, setTargetAtTime: set, setValueAtTime: set, linearRampToValueAtTime: set, exponentialRampToValueAtTime: set });
const node = () => ({ gain: param(), frequency: param(), Q: param(), pan: param(), connect: (to) => to, start() {}, stop() {} });

/** A browser page with working audio, unless `broken` names a method that fails. */
function page(t, broken) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  t.mock.method(console, 'warn', () => {});
  // Birds sing by chance; here they always do, so every run is the same.
  t.mock.method(Math, 'random', () => 0.3);
  const made = [];
  globalThis.document = Object.assign(new EventTarget(), { hidden: false });
  globalThis.AudioContext = class {
    constructor() {
      if (broken === 'constructor') throw new Error('no audio device');
      this.state = 'running';
      this.sampleRate = 100;
      this.currentTime = 0;
      made.push(this);
    }
    createGain() { return node(); }
    createBiquadFilter() { return node(); }
    createOscillator() { return node(); }
    createStereoPanner() { return node(); }
    createBufferSource() {
      if (broken === 'createBufferSource') throw new Error('not supported');
      return node();
    }
    createBuffer() { return { copyToChannel() {} }; }
    async resume() {
      if (broken === 'resume') throw new Error('not allowed');
      this.state = 'running';
    }
    async suspend() { this.state = 'suspended'; }
    async close() { this.state = 'closed'; }
  };
  return {
    audio: createAudio(),
    made,
    wait: (ms) => t.mock.timers.tick(ms),
    show(on) {
      document.hidden = !on;
      document.dispatchEvent(new Event('visibilitychange'));
    },
    repair: () => (broken = undefined),
  };
}

test('a browser without sound answers "off" instead of failing, and can be asked again', (t) => {
  const p = page(t, 'constructor');
  assert.equal(p.audio.toggle(true), false);
  assert.equal(p.audio.enabled, false);
  p.audio.setPlace(0.5);
  p.audio.setEnergy(0.1);
  p.repair();
  assert.equal(p.audio.toggle(true), true);
});

test('sound that fails half way is closed, not left behind', (t) => {
  const p = page(t, 'createBufferSource');
  assert.equal(p.audio.toggle(true), false);
  assert.equal(p.made[0].state, 'closed');
  p.repair();
  assert.equal(p.audio.toggle(true), true);
  assert.equal(p.made.length, 2);
});

// node:test fails a test that leaves a rejected promise behind, which is the point here.
test('a refused start leaves no stray error', async (t) => {
  const p = page(t, 'resume');
  p.audio.toggle(true);
  await new Promise((r) => setImmediate(r));
});

test('switched off, it fades and then rests', (t) => {
  const p = page(t);
  p.audio.toggle(true);
  p.audio.toggle(false);
  assert.equal(p.made[0].state, 'running', 'still fading');
  p.wait(5000);
  assert.equal(p.made[0].state, 'suspended');
  p.show(false);
  p.show(true);
  assert.equal(p.made[0].state, 'suspended', 'coming back to the tab must not wake it');
  p.audio.toggle(true);
  assert.equal(p.made[0].state, 'running');
});

test('switched on again during the fade, it keeps playing', (t) => {
  const p = page(t);
  p.audio.toggle(true);
  p.audio.toggle(false);
  p.wait(1000);
  p.audio.toggle(true);
  p.wait(10000);
  assert.equal(p.made[0].state, 'running');
});

test('switching off what was never on makes nothing', (t) => {
  const p = page(t);
  assert.equal(p.audio.toggle(false), false);
  assert.equal(p.made.length, 0);
});
