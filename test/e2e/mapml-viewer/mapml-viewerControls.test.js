// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/mapml-viewer/mapml-viewerControls.test.js. Upstream read
// the private `_map.contextMenu._items[8]` to find Toggle Controls.
//
// Here the item is found by its contract data-id in the map menu, opened with
// a right-click, as a user would see it; each test loads its own page (D4), in
// CBMTILE on upstream's fixture and again in OSMTILE on its counterpart,
// mapml-viewerControlsOSMTILE.html (D3).
//
// Added: what happens to the item afterwards (contract "Context menus", from
// MapML.js's _toggleControls, which sets it when the map is created and when
// controlslist changes): adding `controls` shows the controls but leaves the
// item disabled, and a controlslist change once controls are on enables it.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';
import { expectControls } from '../../helpers/viewer.js';

const FIXTURES = {
  CBMTILE: 'mapml-viewerControls.html',
  OSMTILE: 'mapml-viewerControlsOSMTILE.html'
};
const MENU =
  '.mapml-contextmenu:not(.mapml-layer-menu):not(.mapml-extent-menu):not(#mapml-copy-submenu)';

const viewer = (page) => page.locator('body > #nocontrols');
const toggleControls = (page) =>
  viewer(page).locator(`${MENU} [data-id="toggle-controls"]`);

async function openMenu(page) {
  await viewer(page).click({ button: 'right' });
  await expect(viewer(page).locator(MENU)).toBeVisible();
}

// The fixture's map has no layers, so its layer control stays hidden.
const hidden = {
  zoom: 'hidden',
  reload: 'hidden',
  fullscreen: 'hidden',
  layer: 'hidden',
  scale: 'hidden'
};
const shown = {
  ...hidden,
  zoom: 'shown',
  reload: 'shown',
  fullscreen: 'shown',
  scale: 'shown'
};

for (const [projection, file] of Object.entries(FIXTURES)) {
  test.describe(
    `Playwright mapml-viewer Element Controls Test (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);
      test.beforeEach(async ({ page }) => {
        await page.goto(file, { waitUntil: 'networkidle' });
        await page.waitForLoadState('load');
        await viewer(page).evaluate((v) => v.whenReady());
      });

      test('Toggle controls context menu disabled when map created with no controls', async ({
        page
      }) => {
        await expectControls(page, hidden, viewer(page));
        await openMenu(page);
        await expect(toggleControls(page)).toBeDisabled();
      });

      test('Adding controls shows them but leaves Toggle Controls disabled', async ({
        page
      }) => {
        await viewer(page).evaluate((v) => v.setAttribute('controls', ''));
        await expectControls(page, shown, viewer(page));
        await openMenu(page);
        await expect(toggleControls(page)).toBeDisabled();
      });

      test('Changing controlslist once controls are on enables Toggle Controls', async ({
        page
      }) => {
        await viewer(page).evaluate((v) => v.setAttribute('controls', ''));
        await expectControls(page, shown, viewer(page));
        await viewer(page).evaluate((v) =>
          v.setAttribute('controlslist', 'noreload')
        );
        await expectControls(
          page,
          { ...shown, reload: 'hidden' },
          viewer(page)
        );
        await openMenu(page);
        await expect(toggleControls(page)).toBeEnabled();
      });
    }
  );
}
