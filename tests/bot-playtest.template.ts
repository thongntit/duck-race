import { expect, test } from '@playwright/test';

// Copy this file to tests/bot-playtest.spec.ts to enable automated playtests.
// The bot drives the game through scripted real input and measures whether the
// game actually progresses: score/objective movement, player motion, softlock
// windows, and error-free play. Adapt `INPUT_SCRIPT` to your game's controls
// and level layout — keep the progression assertion; a bot that cannot make
// the objective move is evidence the game is unclear or broken.
//
// Requires window.__THREE_GAME_DIAGNOSTICS__ (frame/score/complete/player) and
// window.__THREE_GAME_TEST_HOOKS__ (seed/setState) — both ship in the scaffold.

type BotSnapshot = {
  frame: number;
  leaderProgress: number;
  state: string;
};

const INPUT_SCRIPT: Array<{ key?: string; ms: number }> = [
  { key: 'Enter', ms: 800 },
  { ms: 2200 },
  { ms: 2200 },
  { ms: 2200 },
];

test('bot playtest: scripted input drives progress without errors', async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop-chrome',
    'The bot uses keyboard input; mobile touch input is exercised by visual.spec.ts.',
  );
  test.setTimeout(90_000);

  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => {
    window.__THREE_GAME_TEST_HOOKS__?.seed(12345);
    window.__THREE_GAME_TEST_HOOKS__?.setState('setup');
  });

  const sample = (): Promise<BotSnapshot | null> =>
    page.evaluate(() => {
      const d = window.__THREE_GAME_DIAGNOSTICS__;
      if (!d) return null;
      return {
        frame: d.frame,
        leaderProgress: d.leaderProgress,
        state: d.state,
      };
    });

  const before = await sample();
  expect(before, 'diagnostics must be published before the bot can play').not.toBeNull();

  const snapshots: BotSnapshot[] = [before as BotSnapshot];
  let softlockWindows = 0;
  for (const step of INPUT_SCRIPT) {
    if (step.key) await page.keyboard.press(step.key);
    await page.waitForTimeout(step.ms);

    const snap = await sample();
    const prev = snapshots[snapshots.length - 1];
    if (snap) {
      const progressed = snap.leaderProgress > prev.leaderProgress + 0.01;
      if (snap.frame > prev.frame && !progressed && snap.state !== 'complete') softlockWindows += 1;
      snapshots.push(snap);
    }
  }

  const after = snapshots[snapshots.length - 1];
  const report = {
    steps: INPUT_SCRIPT.length,
    framesAdvanced: after.frame - (before as BotSnapshot).frame,
    progressBefore: (before as BotSnapshot).leaderProgress,
    progressAfter: after.leaderProgress,
    complete: after.state === 'complete',
    softlockWindows,
    consoleErrors,
    pageErrors,
  };
  await testInfo.attach('bot-playtest-report', {
    body: JSON.stringify(report, null, 2),
    contentType: 'application/json',
  });
  console.log(`bot playtest: ${JSON.stringify(report)}`);

  expect(pageErrors, 'page errors during bot play').toEqual([]);
  expect(consoleErrors, 'console errors during bot play').toEqual([]);
  expect(report.framesAdvanced, 'game loop must keep running').toBeGreaterThan(100);
  expect(report.progressAfter, 'scripted start should progress the race').toBeGreaterThan(report.progressBefore + 0.35);
  expect(report.softlockWindows, 'race loop repeatedly produced no progress').toBeLessThanOrEqual(2);
});
