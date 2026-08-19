import { expect, test, type Page } from '@playwright/test';

async function prepareDeterministicScreenshot(page: Page, stateName: string): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate((name) => {
    const hooks = window.__THREE_GAME_TEST_HOOKS__;
    if (!hooks) throw new Error('Missing deterministic Three.js test hooks.');
    hooks.seed(12345);
    hooks.setMode('road');
    hooks.setReducedMotion(true);
    hooks.hideDebugUi(true);
    hooks.setState(name);
    hooks.setPausedForScreenshot(true);
  }, stateName);
  await page.waitForTimeout(180);
}

test('active-play visual baseline', async ({ page }, testInfo) => {
  await prepareDeterministicScreenshot(page, 'active-play');
  await expect(page).toHaveScreenshot(`active-play-${testInfo.project.name}.png`, {
    fullPage: true,
    maxDiffPixelRatio: 0.02,
  });
});

test('complete visual baseline', async ({ page }, testInfo) => {
  await prepareDeterministicScreenshot(page, 'complete');
  await expect(page).toHaveScreenshot(`complete-${testInfo.project.name}.png`, {
    fullPage: true,
    maxDiffPixelRatio: 0.02,
  });
});
