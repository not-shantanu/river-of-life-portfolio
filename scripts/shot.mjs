// Usage: node scripts/shot.mjs <name> <scrollP> [wait ms]
// Renders the dev server in headless Edge and saves screenshots/<name>.png.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const [name = 'shot', p = '0', wait = '3500'] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: 'new',
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1440,900'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));

await page.goto('http://localhost:5179/', { waitUntil: 'networkidle0' });
await page.waitForSelector('.loader.ready', { timeout: 60000 });
await page.click('[data-enter=quiet]');
await new Promise((r) => setTimeout(r, 4600));
await page.evaluate((v) => window.__river.scroll.goTo(v, 0.01), Number(p));
await new Promise((r) => setTimeout(r, Number(wait)));
mkdirSync('screenshots', { recursive: true });
await page.screenshot({ path: `screenshots/${name}.png` });
console.log(`saved screenshots/${name}.png`);
await browser.close();
