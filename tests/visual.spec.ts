import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';

type CanvasSample = {
  ok: boolean;
  reason: string;
  variance?: number;
  colorBuckets?: number;
};

async function sampleCanvas(page: import('@playwright/test').Page): Promise<CanvasSample> {
  const canvas = page.locator('#game-canvas');
  const box = await canvas.boundingBox();
  if (!box || box.width < 32 || box.height < 32) return { ok: false, reason: 'canvas-too-small' };
  const buffer = await canvas.screenshot();
  const png = PNG.sync.read(buffer);
  let min = 255;
  let max = 0;
  let alphaPixels = 0;
  const buckets = new Set<string>();
  const stride = Math.max(1, Math.floor((png.width * png.height) / 4096));
  for (let pixel = 0; pixel < png.width * png.height; pixel += stride) {
    const offset = pixel * 4;
    const r = png.data[offset];
    const g = png.data[offset + 1];
    const b = png.data[offset + 2];
    const a = png.data[offset + 3];
    min = Math.min(min, r, g, b);
    max = Math.max(max, r, g, b);
    if (a > 0) alphaPixels += 1;
    buckets.add(`${r >> 4},${g >> 4},${b >> 4},${a >> 6}`);
  }
  const variance = max - min;
  return { ok: alphaPixels > 256 && (variance > 8 || buckets.size > 3), reason: 'sampled', variance, colorBuckets: buckets.size };
}

test('accepts an unlimited lineup and progresses the chosen-duration race', async ({ page }, testInfo) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/');
  await page.locator('[data-race-mode="road"]').click();
  await expect(page.locator('#game-canvas')).toBeVisible();
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  const sample = await sampleCanvas(page);
  expect(sample, JSON.stringify(sample)).toMatchObject({ ok: true });
  const centeredLanes = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.ducks.map((duck) => duck.lane));
  expect(centeredLanes).toEqual([1, 2, 3, 4, 5, 6]);

  const names = Array.from({ length: 12 }, (_, index) => `Duck ${String(index + 1).padStart(2, '0')}`).join('\n');
  await page.locator('#names-input').fill(names);
  await page.locator('#duration-input').fill('5');
  await page.locator('#start-button').click();
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.state === 'countdown');
  const setupDiagnostics = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
  expect(setupDiagnostics?.duckCount).toBe(12);
  expect(setupDiagnostics?.bikeCount).toBe(12);
  expect(setupDiagnostics?.startGatePresent).toBe(false);
  expect(setupDiagnostics?.gameMaster.facingTrack).toBe(true);
  expect(setupDiagnostics?.raceDuration).toBe(5);
  expect(setupDiagnostics?.countdownStep).toBe(3);
  const outfits = setupDiagnostics?.ducks.map((duck) => duck.outfit) ?? [];
  expect(outfits.every(Boolean)).toBe(true);
  expect(new Set(outfits).size).toBeGreaterThanOrEqual(3);
  expect(await page.locator('#countdown-number').textContent()).toBe('3');
  expect(setupDiagnostics?.leaderProgress).toBe(0);
  expect(setupDiagnostics?.cameraView).toBe('chase');
  await expect(page.locator('#camera-button')).toBeVisible();
  await expect(page.locator('#camera-button')).toHaveText('Chase cam');
  await page.locator('#camera-button').click();
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.cameraView === 'wide');
  await expect(page.locator('#camera-button')).toHaveText('Wide cam');
  await page.locator('#camera-button').click();
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.cameraView === 'trackside');
  await expect(page.locator('#camera-button')).toHaveText('Trackside cam');
  await page.locator('#camera-button').click();
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.cameraView === 'chase');
  await page.waitForFunction(() => document.querySelector('#countdown-number')?.textContent === '2');
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.state === 'racing');
  expect(await page.locator('#countdown-number').textContent()).toBe('GO!');
  const before = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.leaderProgress ?? 0);
  await page.waitForTimeout(5200);
  const after = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.leaderProgress ?? 0);
  expect(after).toBeGreaterThan(before + 0.08);

  const screenshot = await page.screenshot({ fullPage: true });
  await testInfo.attach(`${testInfo.project.name}-duck-race`, { body: screenshot, contentType: 'image/png' });
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
