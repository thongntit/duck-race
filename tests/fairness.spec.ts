import { expect, test } from '@playwright/test';

test('items disrupt the front pack instead of preserving a clean leader', async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/');
  await page.locator('#names-input').fill(
    Array.from({ length: 10 }, (_, index) => `Racer ${String(index + 1).padStart(2, '0')}`).join('\n'),
  );
  await page.locator('#duration-input').fill('5');
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__?.seed(12345));
  await page.locator('#start-button').click();
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.state === 'complete', null, { timeout: 20_000 });

  const diagnostics = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
  const shell = diagnostics?.eventLog.find((event) => event.kind === 'shell');
  const banana = diagnostics?.eventLog.find((event) => event.kind === 'banana');
  const affectedNames = new Set(diagnostics?.eventLog.flatMap((event) => event.targets) ?? []);

  expect(diagnostics?.duckCount).toBe(10);
  expect(diagnostics?.raceDuration).toBe(5);
  expect(shell?.targetRanks[0]).toBe(1);
  expect(banana?.effect).toContain('banana peel prop');
  expect(banana?.effect).toContain('collision');
  const lightning = diagnostics?.eventLog.find((event) => event.kind === 'chaos');
  expect(lightning?.effect).toContain('lightning knockback');
  expect(lightning?.targetRanks[0]).toBe(1);
  expect(affectedNames.size).toBeGreaterThanOrEqual(5);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('the core item VFX are active when the chaos event fires', async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/');
  await page.evaluate(() => {
    const hooks = window.__THREE_GAME_TEST_HOOKS__;
    hooks?.seed(12345);
    hooks?.setDuration(5);
    hooks?.setState('active-play');
  });
  await page.waitForFunction(() => {
    const diagnostics = window.__THREE_GAME_DIAGNOSTICS__;
    return (diagnostics?.vfx.bananaWaiting ?? 0) >= 1;
  }, null, { timeout: 10_000 });

  await page.waitForFunction(() => {
    const diagnostics = window.__THREE_GAME_DIAGNOSTICS__;
    const banana = diagnostics?.eventLog.find((event) => event.kind === 'banana');
    return banana?.effect.includes('collision') === true && (diagnostics?.vfx.bananaFalling ?? 0) >= 1;
  }, null, { timeout: 10_000 });

  const diagnostics = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
  expect(diagnostics?.vfx.lightning).toBeGreaterThanOrEqual(2);
  expect(diagnostics?.vfx.bananas).toBeGreaterThanOrEqual(1);
  expect(diagnostics?.vfx.bananaWaiting).toBe(0);
  expect(diagnostics?.vfx.bananaFalling).toBeGreaterThanOrEqual(1);
  expect(diagnostics?.gameMaster.visible).toBe(true);
  expect(diagnostics?.gameMaster.throwCount).toBeGreaterThanOrEqual(5);
  expect(diagnostics?.gameMaster.thrownObject).toMatch(/^gameMasterThrown_/);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
