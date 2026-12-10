// Usage: node scripts/shot.mjs <name> <scrollP> [waitMs] [worldId]
// worldId optional: childhood|pune|mumbai|hyderabad — enters that world after travel.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const [name = 'shot', p = '0', wait = '3500', world = ''] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: 'new',
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1440,900'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));

await page.goto('http://localhost:5179/', { waitUntil: 'networkidle0', timeout: 120000 });
await page.waitForSelector('.loader.ready', { timeout: 120000 });
// Grass, trees and the sea are added after the first view.
await page.waitForSelector('body[data-complete]', { timeout: 120000 });
await page.click('[data-enter=quiet]');
await new Promise((r) => setTimeout(r, 4600));
await page.evaluate((v) => window.__river.scroll.goTo(v, 0.01), Number(p));
await new Promise((r) => setTimeout(r, Number(wait)));
if (world) {
  await page.evaluate((id) => window.__river.enterWorld(id), world);
  await new Promise((r) => setTimeout(r, 2200));
}
mkdirSync('screenshots', { recursive: true });
await page.screenshot({ path: `screenshots/${name}.png` });
console.log(`saved screenshots/${name}.png`);
await browser.close();
