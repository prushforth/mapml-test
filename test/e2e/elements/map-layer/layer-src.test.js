// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/elements/map-layer/layer-src.test.js.
//
// A <map-layer> switching between remote (src) and local/inline content in a
// CBMTILE viewer (map-layer.html). Its <layer-> twin,
// elements/layer-/layer-dash-src, tests the same behaviour for MapML.js's
// legacy element name.
//
// Upstream's second test built on the inline layer the first one left behind;
// here each test loads its own page and sets up what it needs (D4).
import { test, expect } from '@playwright/test';
import { requires } from '../../../helpers/capabilities.js';

const REMOTE_TITLE = 'Canada Base Map - Transportation (CBMT)';

const mapLocation = (viewer) =>
  viewer.evaluate((v) => ({ lat: v.lat, lon: v.lon, zoom: v.zoom }));

// Remove the layer's src and give it the inline <map-extent> from the page's
// <template>, then zoom to it. Two steps, as upstream: done in one, MapML.js
// left the map at the inline extent's min zoom without moving to it.
const makeInline = async (layer) => {
  await layer.evaluate((l) => {
    l.removeAttribute('src');
    return l.whenReady();
  });
  await layer.evaluate(async (l) => {
    const ext = document
      .querySelector('template[data-testid=inline-content]')
      .content.querySelector('map-extent')
      .cloneNode(true);
    l.appendChild(ext);
    await l.whenReady();
    l.zoomTo();
  });
};

test.describe(
  'map-layer local/inline vs remote content/src tests',
  { tag: '@CBMTILE' },
  () => {
    requires(test, 'CBMTILE');

    test.beforeEach(async ({ page }) => {
      await page.goto('map-layer.html', { waitUntil: 'networkidle' });
      await page.waitForLoadState('load');
      await page.getByTestId('viewer').evaluate((v) => v.whenLayersReady());
    });

    test('Test that a map-layer with src attribute can transition to inline content', async ({
      page
    }) => {
      const viewer = page.getByTestId('viewer');
      const layer = page.getByTestId('test-layer');
      await expect(layer).toHaveAttribute('label', 'Remote content');
      // remote source layers return the map-title in the label property
      expect(await layer.evaluate((l) => l.label)).toEqual(REMOTE_TITLE);

      await layer.evaluate((l) => l.zoomTo());
      await expect
        .poll(() => mapLocation(viewer))
        .toEqual(
          expect.objectContaining({
            zoom: 1,
            lat: expect.closeTo(60.28, 2),
            lon: expect.closeTo(-89.78, 2)
          })
        );

      // Without src, and once given inline content, the layer zooms to the
      // inline <map-extent>, whose bounds differ from the remote one's.
      await makeInline(layer);
      await expect
        .poll(() => mapLocation(viewer))
        .toEqual(
          expect.objectContaining({
            zoom: 3,
            lat: expect.closeTo(55.26, 2),
            lon: expect.closeTo(-109.13, 2)
          })
        );
      await expect(layer).not.toHaveAttribute('disabled');

      await layer.evaluate(
        (l) => (l.label = 'You can set the label of a local layer')
      );
      expect(await layer.evaluate((l) => l.label)).toEqual(
        'You can set the label of a local layer'
      );
    });

    test('Test that a map-layer with inline content can transition to remote (src-based) content', async ({
      page
    }) => {
      const viewer = page.getByTestId('viewer');
      const layer = page.getByTestId('test-layer');
      await makeInline(layer);
      await layer.evaluate(
        (l) => (l.label = 'You can set the label of a local layer')
      );
      expect(await layer.evaluate((l) => l.label)).toEqual(
        'You can set the label of a local layer'
      );

      // setting the src attribute should clean out the light DOM, populate SD
      await layer.evaluate((l) => (l.src = 'dummy-cbmtile-cbmt.mapml'));
      await layer.evaluate((l) => l.whenReady());

      // remote source layers return the map-title in the label property
      await expect
        .poll(() => layer.evaluate((l) => l.label))
        .toEqual(REMOTE_TITLE);
      expect(
        await layer.evaluate((l) => l.shadowRoot.querySelector('*') !== null)
      ).toBe(true);
      expect(await layer.evaluate((l) => l.querySelector('*') === null)).toBe(
        true
      );

      await layer.evaluate((l) => l.zoomTo());
      await expect
        .poll(() => mapLocation(viewer))
        .toEqual(
          expect.objectContaining({
            zoom: 1,
            lat: expect.closeTo(60.28, 2),
            lon: expect.closeTo(-89.78, 2)
          })
        );
    });
  }
);
