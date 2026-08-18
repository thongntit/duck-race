#!/usr/bin/env node
import { chromium, devices } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const url = process.argv[2] ?? 'http://127.0.0.1:4188';
const outputDirectory = process.argv[3] ?? 'artifacts/item-events-v2';

async function launchBrowser() {
  try {
    return await chromium.launch({ channel: 'chromium' });
  } catch {
    return chromium.launch();
  }
}

async function capture(browser, mode) {
  const context = await browser.newContext(mode === 'mobile'
    ? { ...devices['iPhone 13'], userAgent: undefined }
    : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('canvas', { state: 'visible', timeout: 10_000 });
  await page.evaluate(() => {
    const hooks = window.__THREE_GAME_TEST_HOOKS__;
    hooks?.seed(12345);
    hooks?.setDuration(5);
    hooks?.setState('active-play');
  });
  await page.waitForFunction(() => {
    const log = window.__THREE_GAME_DIAGNOSTICS__?.eventLog ?? [];
    return log.some((event) => event.kind === 'banana');
  }, null, { timeout: 10_000 });
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.vfx.bananaWaiting ?? 0) >= 1, null, { timeout: 10_000 });
  await page.waitForTimeout(70);

  const placedDiagnostics = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
  const base = `${outputDirectory}/${mode}`;
  await page.locator('canvas').screenshot({ path: `${base}-banana-placed-canvas.png` });
  await page.screenshot({ path: `${base}-banana-placed-full.png`, fullPage: true });
  await writeFile(`${base}-banana-placed.json`, `${JSON.stringify({ mode, diagnostics: placedDiagnostics, consoleErrors, pageErrors }, null, 2)}\n`);

  await page.waitForFunction(() => {
    const diagnostics = window.__THREE_GAME_DIAGNOSTICS__;
    const banana = diagnostics?.eventLog.find((event) => event.kind === 'banana');
    return banana?.effect.includes('collision') === true && (diagnostics?.vfx.bananaFalling ?? 0) >= 1;
  }, null, { timeout: 10_000 });
  await page.waitForTimeout(45);

  const hitDiagnostics = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
  await page.locator('canvas').screenshot({ path: `${base}-banana-hit-canvas.png` });
  await page.screenshot({ path: `${base}-banana-hit-full.png`, fullPage: true });
  await writeFile(`${base}-banana-hit.json`, `${JSON.stringify({ mode, diagnostics: hitDiagnostics, consoleErrors, pageErrors }, null, 2)}\n`);

  await page.waitForFunction(() => {
    const log = window.__THREE_GAME_DIAGNOSTICS__?.eventLog ?? [];
    return log.some((event) => event.kind === 'chaos');
  }, null, { timeout: 10_000 });
  await context.close();
  return { mode, placedDiagnostics, hitDiagnostics, consoleErrors, pageErrors };
}

await mkdir(outputDirectory, { recursive: true });
const browser = await launchBrowser();
try {
  const results = [await capture(browser, 'desktop'), await capture(browser, 'mobile')];
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
