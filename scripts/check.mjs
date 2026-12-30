// Usage: npm test   (builds the site, then runs this against dist/)
// One short visit in a real browser: load, begin, travel, open About, step inside, come back.
// Fails on any script error, failed file or step that does not happen. It uses the installed Chrome;
// set CHROME=/path/to/chrome for another one. Without a graphics card it still runs, but takes minutes.
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';

const SLOW = 300000;
const errors = [];
const server = await preview({ appType: 'mpa', preview: { port: 0, open: false }, logLevel: 'warn' });
let browser;

try {
  const base = `http://localhost:${server.httpServer.address().port}/`;
  browser = await puppeteer.launch({
    ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
    args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : [])],
    protocolTimeout: SLOW,
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(SLOW);
  await page.setViewport({ width: 840, height: 480 });
  page.on('pageerror', (e) => errors.push(`Script error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`Console error: ${m.text()}`));
  page.on('requestfailed', (r) => errors.push(`Did not load: ${r.url()} (${r.failure()?.errorText})`));
  page.on('response', (r) => r.status() >= 400 && errors.push(`Did not load: ${r.url()} (${r.status()})`));

  // Presses through the page rather than by mouse position, so a slow frame cannot make it miss.
  const press = (selector) => page.$eval(selector, (b) => b.click());
  const step = async (name, act, done) => {
    const from = Date.now();
    try {
      await act();
      while (!(await page.evaluate(done))) {
        // Something already broke, or it never came: no use waiting longer.
        if (errors.length) throw new Error('stopped by the error below');
        if (Date.now() - from > SLOW) throw new Error(`did not happen within ${SLOW / 1000}s`);
        await new Promise((r) => setTimeout(r, 250));
      }
    } catch (e) {
      throw new Error(`${name}: ${e.message}`);
    }
    console.log(`ok  ${name} (${((Date.now() - from) / 1000).toFixed(1)}s)`);
  };

  await step('the river loads', () => page.goto(`${base}?q=low`), () => document.querySelector('.loader.ready') && !document.body.classList.contains('no-gl'));
  await step('Begin starts the journey', () => press('[data-begin=quiet]'), () => !document.body.classList.contains('is-loading'));
  await step(
    'a chapter button travels there',
    () => press('[data-stops] button[aria-label="Nanded"]'),
    () => {
      const card = document.querySelector('[data-chapter]');
      return !card.hidden && !card.classList.contains('off') && document.querySelector('[data-ch-title]').textContent === 'Nanded' && location.hash === '#childhood';
    },
  );
  await step(
    'About opens and takes the focus',
    async () => {
      await page.focus('.tools [data-open-about]');
      await page.keyboard.press('Enter');
    },
    () => {
      const about = document.querySelector('[data-about]');
      return about.classList.contains('open') && !about.inert && about.contains(document.activeElement) && document.querySelector('[data-ui]').inert && about.querySelectorAll('.role').length > 0;
    },
  );
  await step(
    'Escape closes About and gives the focus back',
    () => page.keyboard.press('Escape'),
    () => {
      const about = document.querySelector('[data-about]');
      return !about.classList.contains('open') && about.inert && document.activeElement.matches('.tools [data-open-about]');
    },
  );
  await step(
    'Step inside opens the study',
    () => press('[data-enter-btn]'),
    () => {
      const sheet = document.querySelector('[data-sheet]');
      return sheet.classList.contains('open') && !sheet.inert && sheet.querySelector('h2')?.textContent === 'Nanded';
    },
  );
  await step(
    'Back to the river leaves it',
    () => press('[data-leave]'),
    () => !document.body.classList.contains('in-world') && !document.querySelector('[data-ui]').inert && document.querySelector('[data-sheet]').inert,
  );
} catch (e) {
  errors.unshift(`Failed: ${e.message}`);
} finally {
  await browser?.close();
  await server.close();
}

errors.forEach((e) => console.error(e));
console.log(errors.length ? 'The visit did not go well.' : 'The whole visit works.');
process.exit(errors.length ? 1 : 0);
