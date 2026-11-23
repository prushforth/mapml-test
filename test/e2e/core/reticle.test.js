// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/core/reticle.test.js. Upstream ran in one headed
// persistent context (slowMo 500) where each test started from the focus and
// map position the previous one left, slept after each arrow key, and read
// the crosshair's computed display through Leaflet's DOM (div > div). Here
// each test loads its own page (D4) and does what it needs to get there,
// waiting for each move; in CBMTILE on upstream's fixture and again in
// OSMTILE on a counterpart (D3). The crosshair is found by its contract class
// and judged by visibility (docs/CONTRACT.md, "Query crosshair"). What each
// test asserts is upstream's.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';
import { move, open } from '../../helpers/featureIndex.js';

const PROJECTIONS = {
  CBMTILE: 'reticle.html',
  OSMTILE: 'reticleOSMTILE.html'
};

const CROSSHAIR = '.mapml-crosshair';

for (const [projection, file] of Object.entries(PROJECTIONS)) {
  test.describe(
    `Crosshair Reticle Tests (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);

      test.beforeEach(async ({ page }) => {
        // The Fire layer's WMS tiles and query (CBMTILE) are remote; none
        // of the tests needs them.
        await page.route(/^https:\/\//, (route) => route.abort());
        await open(page, file);
      });

      test('Crosshair hidden onload, shows on focus', async ({ page }) => {
        const crosshair = page.locator(CROSSHAIR);
        await expect(crosshair).toBeHidden();
        await page.keyboard.press('Tab');
        await expect(crosshair).toBeVisible();

        // Added (in place of MapML-MapLibre tests/crosshair.spec.ts's check
        // that the crosshair is mounted beside the canvas): it marks the
        // map centre, to within the viewer's border.
        const map = await page.locator('mapml-viewer').boundingBox();
        const mark = await crosshair.boundingBox();
        expect(
          Math.abs(mark.x + mark.width / 2 - (map.x + map.width / 2))
        ).toBeLessThanOrEqual(3);
        expect(
          Math.abs(mark.y + mark.height / 2 - (map.y + map.height / 2))
        ).toBeLessThanOrEqual(3);
      });

      test('Crosshair remains on map move with arrow keys', async ({
        page
      }) => {
        const viewer = page.locator('mapml-viewer');
        const crosshair = page.locator(CROSSHAIR);
        await page.keyboard.press('Tab');
        for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
          await move(viewer, key);
        }
        await expect(crosshair).toBeVisible();
      });

      test('Crosshair shows on esc but hidden on tab out', async ({ page }) => {
        const viewer = page.locator('mapml-viewer');
        const crosshair = page.locator(CROSSHAIR);
        await page.keyboard.press('Tab');
        await move(viewer, 'ArrowUp');
        await page.keyboard.press('Escape');
        await expect(crosshair).toBeVisible();

        await page.click('body');
        await page.keyboard.press('Tab');
        await move(viewer, 'ArrowUp');
        await page.keyboard.press('Tab');
        await expect(crosshair).toBeHidden();
      });

      test('Crosshair hidden when queryable layer is unselected, shows on reselect', async ({
        page
      }) => {
        const viewer = page.locator('mapml-viewer');
        const crosshair = page.locator(CROSSHAIR);
        const layer = page.locator('#query');
        await page.keyboard.press('Tab');
        await move(viewer, 'ArrowUp');
        await layer.evaluate((l) => l.removeAttribute('checked'));
        await expect(crosshair).toBeHidden();

        await layer.evaluate((l) => l.setAttribute('checked', ''));
        await expect(crosshair).toBeVisible();
      });

      // Added (moved in from MapML-MapLibre tests/crosshair.spec.ts): the
      // query extent, rather than its layer, unchecked and checked again.
      test('Crosshair hidden when the query extent is unselected, shows on reselect', async ({
        page
      }) => {
        const viewer = page.locator('mapml-viewer');
        const crosshair = page.locator(CROSSHAIR);
        const extent = page.locator('#query > map-extent');
        await page.keyboard.press('Tab');
        await move(viewer, 'ArrowUp');
        await expect(crosshair).toBeVisible();
        await extent.evaluate((e) => e.removeAttribute('checked'));
        await expect(crosshair).toBeHidden();

        await extent.evaluate((e) => e.setAttribute('checked', ''));
        await expect(crosshair).toBeVisible();
      });

      // Added: focus that a mouse press didn't cause, here a feature's
      // blur() returning focus to the map, shows the crosshair as a key
      // does; a mouse press doesn't.
      test('Crosshair shows when a script focuses the map, not on a mouse press', async ({
        page
      }) => {
        const viewer = page.locator('mapml-viewer');
        const crosshair = page.locator(CROSSHAIR);
        const feature = page.locator('map-feature').first();
        const box = await viewer.boundingBox();
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await expect(viewer).toBeFocused();
        await expect(crosshair).toBeHidden();

        await feature.evaluate((f) => f.focus());
        await expect(crosshair).toBeHidden();
        await feature.evaluate((f) => f.blur());
        await expect(crosshair).toBeVisible();
      });

      // Added (moved in from MapML-MapLibre tests/crosshair.spec.ts): a mouse
      // user doesn't need the crosshair, so pressing the mouse button on the
      // map hides it, though the map keeps focus.
      test('Crosshair hidden on a mouse press on the map', async ({ page }) => {
        const viewer = page.locator('mapml-viewer');
        const crosshair = page.locator(CROSSHAIR);
        await page.keyboard.press('Tab');
        await move(viewer, 'ArrowUp');
        await expect(crosshair).toBeVisible();

        const box = await viewer.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await expect(crosshair).toBeHidden();
        await page.mouse.up();
      });
    }
  );
}
