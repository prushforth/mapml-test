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
//
// Added with the port tests, batch 9, from MapML-MapLibre
// tests/remote-layer.spec.ts: a src that fails dispatches `error` and grafts
// nothing, the other layers drawing on; and a new src replaces the content
// and the label.
import { test, expect } from '@playwright/test';
import { requires } from '../../../helpers/capabilities.js';
import {
  countDifferingPixels,
  settledMapPixels
} from '../../../helpers/render.js';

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

    test('A src that fails dispatches error, grafts nothing, and the other layers draw on', async ({
      page
    }) => {
      const before = await settledMapPixels(page, undefined, 200);
      const result = await page.evaluate(async () => {
        const layer = document.createElement('map-layer');
        layer.setAttribute('data-testid', 'broken');
        layer.setAttribute('checked', '');
        layer.setAttribute('src', 'does-not-exist.mapml');
        const error = new Promise((resolve) =>
          layer.addEventListener('error', (e) =>
            resolve(e.detail?.target === layer)
          )
        );
        document.querySelector('mapml-viewer').appendChild(layer);
        const targeted = await error;
        const ready = await layer.whenReady().then(
          () => 'resolved',
          () => 'rejected'
        );
        return {
          targeted,
          ready,
          grafted: layer.shadowRoot?.childElementCount ?? 0
        };
      });
      expect(result).toEqual({ targeted: true, ready: 'rejected', grafted: 0 });
      const after = await settledMapPixels(page, undefined, 200);
      expect(await countDifferingPixels(page, before, after, 2)).toBe(0);
    });

    test('A new src replaces the content and the label', async ({ page }) => {
      const layer = page.getByTestId('test-layer');
      expect(await layer.evaluate((l) => l.label)).toEqual(REMOTE_TITLE);
      await layer.evaluate((l) => (l.src = 'remote-meta-layer-extent.mapml'));
      await expect
        .poll(() => layer.evaluate((l) => l.label))
        .toEqual('Remote content with extent and zoom metas');
      await layer.evaluate((l) => l.whenReady());
      // Only the new document's <map-extent> (its zoom input's min is 3).
      expect(
        await layer.evaluate((l) =>
          [...l.shadowRoot.querySelectorAll('map-extent')].map(
            (e) => e.querySelector('map-input[type=zoom]').getAttribute('min')
          )
        )
      ).toEqual(['3']);
      expect(await layer.evaluate((l) => l.querySelector('*'))).toBeNull();
    });
  }
);
