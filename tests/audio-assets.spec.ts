import { expect, test } from '@playwright/test';

const audioAssets = [
  '/audio/duck-derby-theme.mp3',
  '/audio/road-race-theme.mp3',
  '/audio/water-race-theme.mp3',
  '/audio/air-race-theme.mp3',
  '/audio/race-master-throw-generated.mp3',
  '/audio/race-master-impact-generated.mp3',
  '/audio/banana-slip-generated.mp3',
  '/audio/lightning-strike-generated.mp3',
];

test('serves the generated audio set and keeps landing mute in sync with race controls', async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/');
  const assets = await page.evaluate(async (urls) => Promise.all(urls.map(async (url) => {
    const response = await fetch(url, { method: 'HEAD' });
    return { url, status: response.status, contentType: response.headers.get('content-type') };
  })), audioAssets);
  for (const asset of assets) {
    expect(asset.status, asset.url).toBe(200);
    expect(asset.contentType, asset.url).toMatch(/^audio\//);
  }

  const landingMute = page.locator('#setup-sound-button');
  await landingMute.click();
  await expect(landingMute).toHaveText('Sound off');
  await expect(landingMute).toHaveAttribute('aria-pressed', 'true');

  await landingMute.click();
  await expect(landingMute).toHaveText('Sound on');
  await expect(landingMute).toHaveAttribute('aria-pressed', 'false');

  await page.locator('#start-button').click();
  await expect(page.locator('#sound-button')).toHaveText('Sound on');
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
