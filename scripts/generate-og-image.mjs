import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

// Run from the repository root: node scripts/generate-og-image.mjs
// Requires Playwright Chromium: npx playwright install --only-shell chromium
// Chinese text uses Microsoft YaHei (微软雅黑), installed with Windows.
// Other hosts must install a Chinese font and set OG_FONT_FAMILY to its exact local name.
// FontFace.load() fails if that font is missing instead of silently rendering fallback glyphs.
const fontFamily = process.env.OG_FONT_FAMILY || 'Microsoft YaHei';
const background = await readFile(new URL('../public/home/world.webp', import.meta.url));
const output = new URL('../public/og-image.png', import.meta.url);
const browser = await chromium.launch();

try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await page.setContent(`<!doctype html>
    <html lang="zh-CN">
      <meta charset="utf-8">
      <style>
        * { box-sizing: border-box; }
        body { margin: 0; width: 1200px; height: 630px; background: #0e1115; }
        .card {
          width: 100%; height: 100%; position: relative; padding: 80px;
          display: flex; flex-direction: column; justify-content: center;
          background:
            linear-gradient(90deg, #0e1115e8 0%, #0e111599 65%, #0e111555),
            linear-gradient(0deg, #0e1115dd, transparent 65%),
            url(data:image/webp;base64,${background.toString('base64')}) center 42% / cover;
        }
        .rule { width: 88px; height: 3px; background: #bba16f; margin-bottom: 32px; }
        h1 {
          margin: 0; color: #e6d7b4; font: 106px/1.15 Georgia, 'Times New Roman', serif;
          letter-spacing: -3px; text-shadow: 0 3px 24px #0009;
        }
        p {
          margin: 28px 0 0; color: #d5d0c4; font: 32px/1.6 'OG Chinese';
          text-shadow: 0 2px 12px #000;
        }
        .frame { position: absolute; inset: 32px; border: 1px solid #bba16f40; }
      </style>
      <div class="card">
        <div class="frame"></div>
        <div class="rule"></div>
        <h1>PoE2.page</h1>
        <p>精选 PoE2 常用工具、资料库与攻略社区</p>
      </div>
    </html>`);
  await page.evaluate(async (family) => {
    const font = new FontFace('OG Chinese', `local(${JSON.stringify(family)})`);
    document.fonts.add(await font.load());
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode()));
    // Decode the CSS background explicitly before capturing it.
    const backgroundImage = new Image();
    backgroundImage.src = getComputedStyle(document.querySelector('.card')).backgroundImage.match(
      /url\("?([^"\)]+)"?\)/,
    )[1];
    await backgroundImage.decode();
  }, fontFamily);
  const screenshot = await page.screenshot({ type: 'png', animations: 'disabled' });
  const png = await sharp(screenshot)
    .png({ palette: true, colours: 256, effort: 10, compressionLevel: 9 })
    .toBuffer();
  if (png.length > 300 * 1024) {
    throw new Error(`Image exceeds 300 KiB: ${png.length} bytes`);
  }
  await writeFile(output, png);
  console.log(`Generated public/og-image.png: 1200×630, ${png.length} bytes, font ${fontFamily}`);
} finally {
  await browser.close();
}
