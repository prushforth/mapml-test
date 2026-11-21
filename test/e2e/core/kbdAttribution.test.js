// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/core/kbdAttribution.test.js. Upstream opened the page in a
// persistent context, reached the attribution control with a fixed eight Tab
// presses (MapML.js's control tab order), and the second test closed the
// dialog the first one had left open. Here each test loads its own page (D4)
// and tabs until focus reaches the attribution control, in CBMTILE on
// upstream's fixture and again in OSMTILE on its counterpart,
// historyOSMTILE.html (D3). The dialog is found through the contract
// (CONTRACT.md, "Keyboard shortcuts dialog").
//
// Added (moved in from MapML-OpenLayers test/attribution.test.js): the same
// dialog opened and closed with the mouse.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';

const PROJECTIONS = {
  CBMTILE: 'mapml-viewer.html',
  OSMTILE: 'historyOSMTILE.html'
};

const viewer = (page) => page.getByTestId('testviewer');
const attribution = (page) =>
  viewer(page).getByTestId('attribution-control');
const shortcutsButton = (page) =>
  attribution(page).getByRole('button', { name: 'Keyboard shortcuts' });
const dialog = (page) => viewer(page).locator('dialog.shortcuts-dialog');

async function open(page, file) {
  await page.goto(file, { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
  await viewer(page).evaluate((v) => v.whenLayersReady());
}

// Tab from the top of the page until focus is in the attribution control
// (its disclosure toggle), as a keyboard user would.
async function tabToAttribution(page) {
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    if (await attribution(page).evaluate((a) => a.matches(':focus-within')))
      return;
  }
  throw new Error('Tab never reached the attribution control');
}

// Upstream's key presses: open the attribution control, Tab to the keyboard
// shortcuts button, and press it.
async function openShortcutsWithKeyboard(page) {
  await tabToAttribution(page);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(shortcutsButton(page)).toBeFocused();
  await page.keyboard.press('Enter');
}

for (const [projection, file] of Object.entries(PROJECTIONS)) {
  test.describe(
    `Keyboard shortcut attribution test (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);

      test.beforeEach(async ({ page }) => {
        await open(page, file);
      });

      test('Keyboard shortcuts attribution opens up dialog', async ({
        page
      }) => {
        await openShortcutsWithKeyboard(page);
        await expect(dialog(page)).toHaveAttribute('open');
      });

      test('X button closes dialog', async ({ page }) => {
        await openShortcutsWithKeyboard(page);
        await expect(dialog(page)).toHaveAttribute('open');
        await page.keyboard.press('Enter');
        await expect(dialog(page)).not.toHaveAttribute('open');
      });

      test('The dialog opens and closes with the mouse', async ({ page }) => {
        await attribution(page).click();
        await shortcutsButton(page).click();
        await expect(dialog(page)).toHaveAttribute('open');
        await dialog(page).getByRole('button', { name: 'Close' }).click();
        await expect(dialog(page)).not.toHaveAttribute('open');
      });
    }
  );
}
