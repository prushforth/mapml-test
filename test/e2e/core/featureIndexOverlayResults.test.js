// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/core/featureIndexOverlayResults.test.js. Upstream ran in
// one headed persistent context (slowMo 1000) where each test started from
// the page and map position the previous one left, slept after each key, read
// the results list through Leaflet-specific DOM paths, and found popups in
// Leaflet's popup pane (those two tests were quarantined). Here each test
// loads its own page (D4) and makes the moves it needs, waiting for each one
// to end; upstream's scenario runs in CBMTILE (upstream's fixture) and again
// in OSMTILE (D3) on featureIndexOverlayOSMTILE.html, whose expected values
// were measured on MapML.js. The results list and popups are read through the
// contract (docs/CONTRACT.md, "Feature index overlay" and "Feature popups").
// Upstream's (10, 600) page click on #map2 is a locator click near the map's
// left edge, clear of the features. What each test asserts is upstream's,
// plus (moved in from MapML-MapLibre tests/feature-index-control.spec.ts)
// that the reticle stays hidden behind a popup opened from the index.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';
import {
  OVERLAY,
  RETICLE,
  SR_ONLY,
  expectOverlay,
  move,
  open,
  results
} from '../../helpers/featureIndex.js';

const PROJECTIONS = {
  CBMTILE: {
    file: 'featureIndexOverlay.html',
    // The rows after one ArrowRight from the start.
    moved: { count: 2, first: '1 Maine' }
  },
  OSMTILE: {
    file: 'featureIndexOverlayOSMTILE.html',
    // OSMTILE zoom 3 covers a little more ground than CBMTILE zoom 2, so
    // the same pan leaves Massachusetts behind (measured on MapML.js).
    moved: { count: 1, first: '1 Maine' }
  }
};

for (const [projection, { file, moved }] of Object.entries(PROJECTIONS)) {
  test.describe(
    `Feature Index Overlay results test (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);

      test.beforeEach(async ({ page }) => {
        await open(page, file);
      });

      // Tab into #map1 and expect its first page of results.
      async function firstPage(page) {
        const rows = results(page.locator('#map1'));
        await page.keyboard.press('Tab');
        await expect(rows).toHaveCount(8);
        return rows;
      }

      test('Feature index content is correct', async ({ page }) => {
        const rows = await firstPage(page);
        await expect(rows.nth(0)).toContainText('1 Vermont');
        await expect(rows.nth(7)).toContainText('9 More results');
      });

      test('Feature index more results are correct', async ({ page }) => {
        const rows = await firstPage(page);
        await page.keyboard.press('9');

        await expect(rows).toHaveCount(5);
        await expect(rows.nth(0)).toContainText('1 Pennsylvania');
        await expect(rows.nth(4)).toContainText('8 Previous results');
      });

      test('Feature index previous results are correct', async ({ page }) => {
        const rows = await firstPage(page);
        await page.keyboard.press('9');
        await expect(rows).toHaveCount(5);
        await page.keyboard.press('8');

        await expect(rows).toHaveCount(8);
      });

      test('Feature index content is correct on moveend', async ({ page }) => {
        const map1 = page.locator('#map1');
        const rows = await firstPage(page);
        await move(map1, 'ArrowRight');

        await expect(rows).toHaveCount(moved.count);
        await expect(rows.nth(0)).toContainText(moved.first);
      });

      test('Feature index message for "No features found", reticle still visible', async ({
        page
      }) => {
        const map1 = page.locator('#map1');
        await firstPage(page);
        await move(map1, 'ArrowRight');
        await move(map1, 'ArrowUp');

        await expectOverlay(map1);
        await expect(results(map1)).toHaveText(['No features found']);
      });

      // Focus #map2 and move until the two restaurants are under the reticle.
      // Every move re-fetches the layer's restaurants, and until they arrive
      // the list can still name the features the move cleared, which number
      // keys can't open; upstream's slowMo gave them time to, so each move
      // waits for its fetch, and for the response to be drawn.
      async function restaurants(page) {
        const map2 = page.locator('#map2');
        await map2.click({ position: { x: 10, y: 100 } });
        for (const key of ['ArrowRight', 'Control+ArrowUp']) {
          const fetched = page.waitForResponse(/\/restaurants\//);
          await move(map2, key);
          await (await fetched).finished();
          await page.evaluate(async () => {
            for (let i = 0; i < 2; i++) {
              await new Promise((resolve) => requestAnimationFrame(resolve));
            }
          });
        }
        await expect(results(map2).nth(0)).toContainText(
          '1 Hareg Cafe & Variety'
        );
        return map2;
      }

      // The open popup's content: the visible one, as a closed popup may
      // stay in the DOM.
      const popups = (viewer) =>
        viewer.locator('.mapml-popup-content').filter({ visible: true });

      test('Popup test with templated features', async ({ page }) => {
        const map2 = await restaurants(page);
        await page.keyboard.press('1');

        await expect(popups(map2)).toHaveCount(1);
        await expect(popups(map2)).toContainText('Hareg Cafe & Variety');
      });

      test('Opening another popup with index keys closes already open popup', async ({
        page
      }) => {
        const map2 = await restaurants(page);
        await page.keyboard.press('1');
        await expect(popups(map2)).toContainText('Hareg Cafe & Variety');
        await page.keyboard.press('2');

        await expect(popups(map2)).toHaveCount(1);
        await expect(popups(map2)).toContainText('Banditos');
        await expect(map2.locator(OVERLAY)).not.toHaveClass(SR_ONLY);
        // Added: the reticle stays hidden behind the popup.
        await expect(map2.locator(RETICLE)).toBeHidden();
      });
    }
  );
}
