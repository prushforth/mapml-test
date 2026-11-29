// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/layers/featureLayer.test.js.
//
// featureLayer.html is a CBMTILE <map is="web-map"> at zoom 2, 500px square,
// with four layers: "Arizona" (inline features in each coordinate system),
// "Static MapML with tiles", "vector states" (#US, a <map-layer src>) and
// "Inline Feature" (#inline, one feature without <map-properties>). It stays
// in CBMTILE (D3): its features' coordinates and the extents expected of them
// are CBMTILE's.
//
// Upstream ran the shared isVisible and zoomLimit suites (quarantined here
// until the zoom buttons had data-testids) and read Leaflet's SVG, in one
// persistent context per describe: the number of paths drawn for the remote
// layer, the `d` of the tilematrix, pcrs and tcrs features' paths, and the
// inline feature's `d` and the absence of a class (`leaflet-interactive`) on
// it. Each test now loads the page itself (D4), and what is drawn is judged
// by pixels (D5): each feature is styled in a colour nothing else on the map
// has, and where that colour is painted must match upstream's `d`, which is
// in the map's pixels at load. All three implementations paint within a
// pixel of it. Not being interactive is judged by what a user meets
// (docs/CONTRACT.md, "Feature elements"): the pointer goes through the
// feature to one beneath it, whose tooltip and popup it gets, and the
// feature gets no `click`.
//
// Fixture: the three features and the inline one carry a class naming their
// coordinate system (tilematrix, pcrs, tcrs) or `inline`, for the colours.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';
import {
  mapPixels,
  pixelsOfColour,
  settledMapPixels
} from '../../helpers/render.js';

import isVisible from './general/isVisible.js';
import zoomLimit from './general/zoomLimit.js';
import extentProperty from './general/extentProperty.js';

let expectedPCRS = {
    topLeft: {
      horizontal: -34655800,
      vertical: 39310000
    },
    bottomRight: {
      horizontal: 14450964.88019643,
      vertical: -9796764.88019643
    }
  },
  expectedGCRS = {
    topLeft: {
      horizontal: -169.78391348558873,
      vertical: -60.79113663130127
    },
    bottomRight: {
      horizontal: 79.6961805581841,
      vertical: -60.79110984572508
    }
  };

const VIEWER = 'map[is="web-map"]';
// The map is 500px square; captures take all of it, so their pixels are the
// map's.
const SIZE = 500;
// How far (CSS px) a painted edge may be from upstream's path: half the
// stroke, and antialiasing.
const NEAR = 3;
// A pixel is a feature's colour when each channel is within this of it.
const TOLERANCE = 8;

// Each feature's colour, and the box upstream's path `d` spans, clipped to
// the map: [[left, right], [top, bottom]].
const FEATURES = {
  // M330 83L586 83L586 339L330 339L330 83z
  tilematrix: { colour: [255, 0, 255], box: [[330, 500], [83, 339]] },
  // M153 508L113 146L-161 220L-107 436z
  pcrs: { colour: [255, 255, 0], box: [[0, 153], [146, 500]] },
  // M285 373L460 380L468 477L329 459z
  tcrs: { colour: [0, 255, 255], box: [[285, 468], [373, 477]] },
  // M74 -173L330 -173L330 83L74 83L74 -173z
  inline: { colour: [255, 128, 0], box: [[74, 330], [0, 83]] }
};
// A point on the inline feature.
const ON_INLINE = { x: 200, y: 40 };

const layer = (page, selector) => page.locator(`${VIEWER} > ${selector}`);

async function open(page) {
  await page.goto('featureLayer.html', { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
  await page.locator(VIEWER).evaluate((v) => v.whenLayersReady());
}

// Paint each named feature fully in its colour, with a <map-style> in its
// layer, and hide the controls and the other layers' content, which would
// otherwise cover or blend with them.
async function paint(page, names) {
  await page.locator(VIEWER).evaluate(
    (map, features) => {
      map.controls = false;
      for (const id of ['#US', '[label="Static MapML with tiles"]']) {
        map.querySelector(`:scope > map-layer${id}`).checked = false;
      }
      const hex = (c) =>
        '#' + c.map((n) => n.toString(16).padStart(2, '0')).join('');
      for (const [name, colour] of features) {
        const layer = map.querySelector(
          name === 'inline'
            ? ':scope > map-layer#inline'
            : ':scope > map-layer[label="Arizona"]'
        );
        const style = document.createElement('map-style');
        style.textContent = `.${name} { fill: ${hex(colour)}; fill-opacity: 1;
          stroke: ${hex(colour)}; stroke-opacity: 1; }`;
        layer.appendChild(style);
      }
    },
    names.map((name) => [name, FEATURES[name].colour])
  );
}

// The box the named feature's colour is painted in, once it is painted.
async function paintedBox(page, name) {
  let box;
  await expect
    .poll(async () => {
      const capture = await mapPixels(page, VIEWER, SIZE);
      const pixels = await pixelsOfColour(
        page,
        capture,
        FEATURES[name].colour,
        TOLERANCE
      );
      if (pixels.length === 0) return null;
      const xs = pixels.map(([x]) => x);
      const ys = pixels.map(([, y]) => y);
      box = [
        [Math.min(...xs), Math.max(...xs)],
        [Math.min(...ys), Math.max(...ys)]
      ];
      return box;
    }, `${name} feature painted`)
    .not.toBeNull();
  return box;
}

async function expectPaintedAsUpstream(page, name) {
  await paint(page, [name]);
  const painted = await paintedBox(page, name);
  const expected = FEATURES[name].box;
  for (const axis of [0, 1]) {
    for (const end of [0, 1]) {
      expect(
        Math.abs(painted[axis][end] - expected[axis][end]),
        `${name}: painted ${JSON.stringify(painted)}, upstream ${JSON.stringify(expected)}`
      ).toBeLessThanOrEqual(NEAR);
    }
  }
}

test.describe(
  'Playwright featureLayer (Static Features) Layer Tests',
  { tag: '@CBMTILE' },
  () => {
    requires(test, 'CBMTILE');

    isVisible.test('featureLayer.html', 5, 2);
    zoomLimit.test('featureLayer.html', 3, 1);
    extentProperty.test('featureLayer.html', expectedPCRS, expectedGCRS);

    test.describe('Retrieved Static Features Tests', () => {
      test.beforeEach(async ({ page }) => {
        await open(page);
      });

      test('Loading in retrieved features', async ({ page }) => {
        const us = layer(page, 'map-layer#US');
        // the layer's document's features, in its shadow root
        // (docs/CONTRACT.md, "Public API that specs may use")...
        expect(
          await us.evaluate(
            (l) => l.shadowRoot.querySelectorAll('map-feature').length
          )
        ).toBe(52);
        // ...are drawn: the map changes when the layer is hidden.
        const drawn = await settledMapPixels(page, VIEWER, SIZE);
        await us.evaluate((l) => (l.checked = false));
        await expect
          .poll(async () =>
            (await mapPixels(page, VIEWER, SIZE)).equals(drawn)
          )
          .toBe(false);
      });

      test('Loading in tilematrix feature', async ({ page }) => {
        await expectPaintedAsUpstream(page, 'tilematrix');
      });

      test('Loading in pcrs feature', async ({ page }) => {
        await expectPaintedAsUpstream(page, 'pcrs');
      });

      test('Loading in tcrs feature', async ({ page }) => {
        await expectPaintedAsUpstream(page, 'tcrs');
      });

      test('valid <layer>.extent', async ({ page }) => {
        // this is the us_pop_density.mapml layer
        const layerExtent = await layer(page, 'map-layer#US').evaluate(
          (layer) => layer.extent
        );
        expect(layerExtent.topLeft.pcrs).toEqual({
          horizontal: -34655800,
          vertical: 39310000
        });
        // gcrs values go through proj4's inverse projection, whose transcendental
        // math varies in the last ulp or two between browser/V8 versions
        expect(layerExtent.topLeft.gcrs.horizontal).toBeCloseTo(
          -169.78391348558873,
          6
        );
        expect(layerExtent.topLeft.gcrs.vertical).toBeCloseTo(
          -60.79113663130127,
          6
        );
        expect(layerExtent.bottomRight.pcrs).toEqual({
          horizontal: 14450964.88019643,
          vertical: -9796764.88019643
        });
        expect(layerExtent.bottomRight.gcrs.horizontal).toBeCloseTo(
          79.6961805581841,
          6
        );
        expect(layerExtent.bottomRight.gcrs.vertical).toBeCloseTo(
          -60.79110984572508,
          6
        );
        // corrected logic for MapLayer._calculateBounds min/maxNativeZoom
        // there are a bunch of features loaded at map zoom=2. Two have default
        // (no) zoom attribute, all the others have zoom=0. So, the minNativeZoom
        // should be 0, while the maxNativeZoom should be 2.
        // there is a <map-meta name="zoom" content="min=2,max=2,value=0"></map-meta>
        // so the min/maxZoom should be 2.
        expect(layerExtent.zoom).toEqual({
          maxNativeZoom: 2,
          minNativeZoom: 0,
          maxZoom: 2,
          minZoom: 2
        });
        expect(layerExtent.projection).toEqual('CBMTILE');
      });
    });

    test.describe('Inline Static Features Tests', () => {
      test.beforeEach(async ({ page }) => {
        await open(page);
      });

      test('Feature without properties renders & is not interactable', async ({
        page
      }) => {
        await expectPaintedAsUpstream(page, 'inline');

        // A feature with a popup beneath it, in a layer drawn below its own.
        const inline = layer(page, 'map-layer#inline > map-feature');
        await inline.evaluate((f) => {
          window.inlineClicks = 0;
          f.addEventListener('click', () => window.inlineClicks++);
          const below = document.createElement('map-feature');
          below.setAttribute('zoom', '2');
          below.innerHTML = `<map-featurecaption>Below</map-featurecaption>
            <map-properties><h1>Below</h1></map-properties>
            <map-geometry cs="tilematrix"><map-polygon>
              <map-coordinates>10 10 11 10 11 11 10 11 10 10</map-coordinates>
            </map-polygon></map-geometry>`;
          f.closest('map')
            .querySelector(':scope > map-layer[label="Arizona"]')
            .appendChild(below);
        });
        const map = page.locator(VIEWER);
        const tooltips = map
          .locator('[role="tooltip"]')
          .filter({ visible: true });
        // Hovering the inline feature shows the tooltip of the one beneath,
        // once that is drawn.
        await expect(async () => {
          await page.mouse.move(0, 0);
          await map.hover({ position: ON_INLINE, force: true });
          await expect(tooltips).toHaveText(['Below'], { timeout: 1000 });
        }).toPass();

        await map.click({ position: ON_INLINE, force: true });
        const popups = map
          .locator('.mapml-popup-content')
          .filter({ visible: true });
        await expect(popups).toHaveCount(1);
        await expect(popups.getByRole('heading')).toHaveText('Below');
        expect(await page.evaluate(() => window.inlineClicks)).toBe(0);
      });
    });
  }
);
