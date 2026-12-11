// Génère l'image d'aperçu des liens (1200x630) et les icônes du site à partir de og.html.
// Usage : node scripts/og/render.mjs   (nécessite Playwright + Chromium)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, '../../app');

const iconHtml = (size) => `<!DOCTYPE html><html><body style="margin:0;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at 35% 30%, #2C251C, #14110D 70%);">
  <div style="width:84%;height:84%;border-radius:50%;border:${Math.max(2, size / 40)}px solid #B8975A;display:flex;align-items:center;justify-content:center;
    font-family:'DejaVu Serif',serif;font-size:${size * 0.5}px;line-height:1;color:#C9A96A;">♞</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto('file://' + path.join(here, 'og.html'));
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
// JPEG : WhatsApp n'affiche la grande image que si elle pèse moins d'environ 300 Ko.
for (const file of ['opengraph-image.jpg', 'twitter-image.jpg']) {
  await page.screenshot({ path: path.join(app, file), type: 'jpeg', quality: 88 });
}

for (const [file, size] of [['icon.png', 512], ['apple-icon.png', 180]]) {
  const p = await browser.newPage({ viewport: { width: size, height: size } });
  await p.setContent(iconHtml(size));
  await p.screenshot({ path: path.join(app, file) });
}
await browser.close();
console.log('Images générées dans app/.');
