// The `<map-layer>.extent` checks upstream's layers/ specs share (MapML.js
// test/e2e/layers/general/extentProperty.js). Upstream opened the fixture
// once, in a persistent context, and slept before reading; each test now
// loads it itself and waits for the layers (docs/PLAN.md, D4).
import { test, expect } from '@playwright/test';
import { open, viewer } from './open.js';

const runTests = (path, expectedPCRS, expectedGCRS) => {
  test.describe(`<Layer>.extent Property Tests for ${
    path.split('.')[0]
  }`, () => {
    const layer = (page, n) => viewer(page).locator(':scope > map-layer').nth(n);

    test.beforeEach(async ({ page }) => {
      await open(page, path);
    });

    test('<map-layer>.extent test', async ({ page }) => {
      const extent = await layer(page, 0).evaluate((layer) => layer.extent);
      expect(extent.hasOwnProperty('zoom')).toBeTruthy();
      expect(extent.hasOwnProperty('topLeft')).toBeTruthy();
      expect(extent.hasOwnProperty('bottomRight')).toBeTruthy();
      expect(extent.hasOwnProperty('projection')).toBeTruthy();
      expect(extent.topLeft.pcrs).toEqual(expectedPCRS.topLeft);
      expect(extent.bottomRight.pcrs).toEqual(expectedPCRS.bottomRight);
      // gcrs values go through proj4's inverse projection, whose transcendental
      // math varies in the last ulp or two between browser/V8 versions
      expect(extent.topLeft.gcrs.horizontal).toBeCloseTo(
        expectedGCRS.topLeft.horizontal,
        6
      );
      expect(extent.topLeft.gcrs.vertical).toBeCloseTo(
        expectedGCRS.topLeft.vertical,
        6
      );
      expect(extent.bottomRight.gcrs.horizontal).toBeCloseTo(
        expectedGCRS.bottomRight.horizontal,
        6
      );
      expect(extent.bottomRight.gcrs.vertical).toBeCloseTo(
        expectedGCRS.bottomRight.vertical,
        6
      );
    });
    test('2nd <map-layer>.extent test', async ({ page }) => {
      const extent = await layer(page, 1).evaluate((layer) => layer.extent);
      expect(extent.hasOwnProperty('zoom')).toBeTruthy();
      expect(extent.hasOwnProperty('topLeft')).toBeTruthy();
      expect(extent.hasOwnProperty('bottomRight')).toBeTruthy();
      expect(extent.hasOwnProperty('projection')).toBeTruthy();
    });
  });
};

// `test` is already bound to the Playwright import, so the suite factory is
// exported as a property, keeping call sites (`helper.test(...)`) unchanged.
export default { test: runTests };
