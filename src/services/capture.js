import path from 'node:path';
import { chromium } from 'playwright';

export const CHROMIUM_LINUX_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-gpu',
];

/**
 * Captures frame-by-frame 1080x1920 PNG screenshots using Headless Chromium with VPS/Linux flags.
 */
export async function captureFrames({
  url,
  framesDir,
  totalFrames,
  fps = 30,
  onProgress = () => {},
}) {
  const deltaMs = 1000 / fps;
  let browser;

  try {
    browser = await chromium.launch({
      headless: true,
      args: CHROMIUM_LINUX_ARGS,
    });

    const context = await browser.newContext({
      viewport: { width: 1080, height: 1920 },
      deviceScaleFactor: 1,
    });

    const page = await context.newPage();
    page.on('pageerror', (err) => {
      console.error('\n[Browser Sayfa Hatasi]', err.message);
    });

    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__ENGINE_READY__ === true, { timeout: 15000 });

    // Wait briefly for Google Fonts to settle if online, without blocking offline runs
    await page.evaluate(async () => {
      try {
        await Promise.race([
          document.fonts.ready,
          new Promise((resolve) => setTimeout(resolve, 2500)),
        ]);
      } catch {
        // Fallback fonts handle offline rendering
      }
    });

    const startTime = Date.now();

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      const currentMs = frameIdx * deltaMs;
      await page.evaluate((ms) => window.seekTo(ms), currentMs);

      const frameName = `frame_${String(frameIdx + 1).padStart(5, '0')}.png`;
      await page.screenshot({
        path: path.join(framesDir, frameName),
        type: 'png',
      });

      if ((frameIdx + 1) % 5 === 0 || frameIdx + 1 === totalFrames) {
        onProgress(frameIdx + 1, totalFrames);
      }
    }

    const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1);
    return { totalFrames, elapsedSec };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}
