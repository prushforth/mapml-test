// The "layer out of its zoom range" checks upstream's layers/ specs share
// (MapML.js test/e2e/layers/general/isVisible.js), for the fixture's first
// layer. Upstream zoomed in `zoomIn` times, past the layer's maximum zoom,
// then out `zoomOut + zoomIn - 1` times, below its minimum, clicking Leaflet's
// zoom buttons in one page, and read the italic style of the layer's name in
// the layer control. Each test now loads the fixture itself (docs/PLAN.md,
// D4): the first clicks in `zoomIn` times, the second out `zoomOut - 1` times,
// where upstream's sequence ends. The zoom buttons are found by data-testid,
// and the layer by its label; it must be `disabled`, which the layer control
// shows with a disabled checkbox and an italic name (docs/CONTRACT.md, "Link
// elements").
import { test, expect } from '@playwright/test';
import { clickZoom, open, viewer } from './open.js';

const runTests = (path, zoomIn, zoomOut) => {
  test.describe(`isVisible Property Tests for ${path.split('.')[0]}`, () => {
    test.beforeEach(async ({ page }) => {
      await open(page, path);
    });

    async function expectOutOfRange(page) {
      const layer = viewer(page).locator(':scope > map-layer').first();
      await expect(layer).toHaveAttribute('disabled');
      const label = await layer.evaluate((l) => l.label);
      const layerControl = viewer(page).getByTestId('layer-control');
      await layerControl.hover();
      const group = layerControl.getByRole('group', {
        name: label,
        exact: true
      });
      await expect(
        group.getByRole('checkbox', { name: label, exact: true })
      ).toBeDisabled();
      await expect(group.getByText(label, { exact: true })).toHaveCSS(
        'font-style',
        'italic'
      );
    }

    test('isVisible property false when zoomed out of bounds (zooming in)', async ({
      page
    }) => {
      await clickZoom(page, 'in', zoomIn);
      await expectOutOfRange(page);
    });
    test('isVisible property false when zoomed out of bounds (zooming out)', async ({
      page
    }) => {
      await clickZoom(page, 'out', zoomOut - 1);
      await expectOutOfRange(page);
    });
  });
};

// `test` is already bound to the Playwright import, so the suite factory is
// exported as a property, keeping call sites (`helper.test(...)`) unchanged.
export default { test: runTests };
