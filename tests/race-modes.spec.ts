import { expect, test } from '@playwright/test';

test.describe('race worlds', () => {
  test('Enter in the lineup input creates a new line without starting the race', async ({ page }) => {
    await page.goto('/');

    const namesInput = page.locator('#names-input');
    await namesInput.fill('Waddles\nMayo');
    await namesInput.evaluate((element) => {
      const textarea = element as HTMLTextAreaElement;
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    });
    await namesInput.press('Enter');

    await expect(namesInput).toHaveValue('Waddles\nMayo\n');
    await expect.poll(async () => (await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__))?.state).toBe('setup');
  });

  test('random mode is the default and resolves from the seed', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto('/');
    await expect(page.locator('[data-race-mode="random"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#start-button')).toContainText('Start random race');
    const setup = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(setup?.raceModeSelection).toBe('random');

    await page.evaluate(() => {
      const hooks = window.__THREE_GAME_TEST_HOOKS__;
      hooks?.seed(20260819);
      hooks?.setMode('random');
      hooks?.setState('active-play');
    });
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.state === 'racing');
    const first = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(first?.raceModeSelection).toBe('random');
    expect(['road', 'water', 'air']).toContain(first?.raceMode);

    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__?.setState('setup'));
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__?.setState('active-play'));
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.state === 'racing');
    const second = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(second?.raceMode).toBe(first?.raceMode);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('water mode swaps in the deep river course and completes', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto('/');
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__?.setMode('water'));
    await expect(page.locator('[data-race-mode="water"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#start-button')).toContainText('Start water race');

    const setup = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(setup?.raceMode).toBe('water');
    expect(setup?.courseLabel).toBe('RIVER RUN');
    expect(setup?.bikeCount).toBe(0);
    expect(setup?.quality.shadowMap).toBe(0);

    await page.locator('#duration-input').fill('5');
    await page.locator('#start-button').click();
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.state === 'complete', null, { timeout: 20_000 });
    const complete = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(complete?.raceMode).toBe('water');
    expect(complete?.eventLog.length).toBeGreaterThanOrEqual(5);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('air mode uses cloud-course framing and flight racers', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto('/');
    await page.evaluate(() => {
      const hooks = window.__THREE_GAME_TEST_HOOKS__;
      hooks?.seed(12345);
      hooks?.setDuration(5);
      hooks?.setMode('air');
      hooks?.setState('active-play');
    });
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.state === 'racing');
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.eventLog.length ?? 0) >= 2, null, { timeout: 10_000 });

    const diagnostics = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    expect(diagnostics?.raceMode).toBe('air');
    expect(diagnostics?.courseLabel).toBe('SKYWAY GRAND PRIX');
    expect(diagnostics?.bikeCount).toBe(0);
    expect(diagnostics?.ducks.length).toBeGreaterThanOrEqual(2);
    await expect(page.locator('#race-mode-label')).toHaveText('SKYWAY GRAND PRIX');
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
