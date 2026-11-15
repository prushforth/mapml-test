// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/core/featureIndexOverlayFocus.test.js. Upstream ran in one
// headed persistent context (slowMo 250) where each test started from the
// focus and map position the previous one left, slept after Tab, and found
// controls and menu items by their English titles and text. Here each test
// loads its own page (D4) and does what it needs to get there, in CBMTILE on
// upstream's fixture and again in OSMTILE on a counterpart (D3). Controls are
// found by their contract data-testid, menu items by data-id, and the
// feature index overlay by its contract classes (docs/CONTRACT.md). What each
// test asserts is upstream's.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';

test.use({
  geolocation: { longitude: -75.705278, latitude: 45.397778 },
  permissions: ['geolocation']
});

const PROJECTIONS = {
  CBMTILE: 'featureIndexOverlay.html',
  OSMTILE: 'featureIndexOverlayOSMTILE.html'
};

const RETICLE = '.mapml-feature-index-box';
const OVERLAY = 'output.mapml-feature-index';
// The overlay's live region is visually hidden while the map isn't focused.
const SR_ONLY = /(^|\s)mapml-screen-reader-output(\s|$)/;

// Load the page and wait for every viewer's layers.
async function open(page, file) {
  await page.goto(file);
  await page.evaluate(() =>
    Promise.all(
      [...document.querySelectorAll('mapml-viewer')].map((v) =>
        v.whenLayersReady()
      )
    )
  );
}

// The reticle is visible and the overlay's live region is not visually hidden
// (or, with `shown` false, the reverse).
async function expectOverlay(viewer, shown = true) {
  const reticle = viewer.locator(RETICLE);
  const overlay = viewer.locator(OVERLAY);
  if (shown) {
    await expect(reticle).toBeVisible();
    await expect(overlay).not.toHaveClass(SR_ONLY);
  } else {
    await expect(reticle).toBeHidden();
    await expect(overlay).toHaveClass(SR_ONLY);
  }
}

// Press `key` with focus in `viewer`'s map and wait for the move it makes.
// The listener is in place before the key is pressed.
async function move(viewer, key) {
  await viewer.evaluate((v) => {
    window.moved = new Promise((resolve) =>
      v.addEventListener('map-moveend', resolve, { once: true })
    );
  });
  await viewer.page().keyboard.press(key);
  await viewer.page().evaluate(() => window.moved);
}

for (const [projection, file] of Object.entries(PROJECTIONS)) {
  test.describe(
    `Feature Index Overlay Focus tests (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);

      test.beforeEach(async ({ page }) => {
        await open(page, file);
      });

      test('Feature index overlay and reticle shows on focus', async ({
        page
      }) => {
        const map1 = page.locator('#map1');
        await expectOverlay(map1, false);

        await page.keyboard.press('Tab');
        await expectOverlay(map1);
      });

      test('Feature index overlay and reticle show on fullscreen', async ({
        page
      }) => {
        const map1 = page.locator('#map1');
        await map1.getByTestId('fullscreen-control').click();
        await expectOverlay(map1);
      });

      test('Feature index overlay and reticle show on reload', async ({
        page
      }) => {
        const map1 = page.locator('#map1');
        await page.keyboard.press('Tab');
        await move(map1, 'ArrowRight');
        await map1.getByTestId('reload-control').click();
        await expectOverlay(map1);
      });

      test('Feature index overlay and reticle show on history-based navigation', async ({
        page
      }) => {
        const map1 = page.locator('#map1');
        const back = map1.locator('.mapml-contextmenu [data-id="back"]');
        await page.keyboard.press('Tab');
        for (const key of ['ArrowRight', 'ArrowUp', 'ArrowRight', 'ArrowLeft']) {
          await move(map1, key);
        }
        for (let i = 0; i < 2; i++) {
          await page.keyboard.press('Shift+F10');
          await back.click();
        }
        await expectOverlay(map1);
      });

      test('Feature index overlay and reticle show on geolocation activation, deactivation', async ({
        page
      }) => {
        const map3 = page.locator('#map3');
        const locate = map3.getByTestId('locate-control');
        await locate.click();
        await expectOverlay(map3);

        await locate.click();
        await expectOverlay(map3);
      });

      test('Feature index overlay and reticle show after following a link', async ({
        page
      }) => {
        const map3 = page.locator('#map3');
        await map3.click();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Enter');
        await expectOverlay(map3);
      });
    }
  );
}
