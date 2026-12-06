// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/layers/templatedImageLayer.test.js.
//
// templatedImageLayer.html is a full-window CBMTILE <map is="web-map"> with
// "Toporama", a <map-link rel="image"> to images/toporama_en.jpg, which
// serves the same picture whatever the BBOX, and "Static MapML with tiles".
//
// Upstream ran the shared isVisible, zoomLimit and extentProperty suites,
// then, in one persistent context with slowMo, where each test went on from
// the state the previous one left: panned up five times with the keyboard,
// unchecked and checked the layer in the layer control, and read Leaflet's
// `_location` of the image (that the image was placed at the view, not where
// it was before the pan); and, after four keyboard moves, counted Leaflet's
// loaded images (that the previous images were removed). Each test now loads
// the page itself (D4), and the image is judged by pixels (D5). The picture
// covers the view, so after the toggle the map must look as it did before
// it. An opaque picture hides any image left beneath it, so the removal test
// serves the same picture made half transparent: after moves that end where
// the map started, the map must look as it did at load. Its moves are
// upstream's keys in another order (up, left, down, right), so that every
// move is to a view not seen before, and fetches.
//
// templatedImageLayerOSMTILE.html is an OSMTILE counterpart (D3), whose
// location inputs have no min/max (the whole projection).
//
// Added, from MapML-OpenLayers test/templated-image.test.js and MapML-MapLibre
// tests/wms-image.spec.ts: the image fetched is of the view, the map's size,
// with the tref's other parameters as they are; removing the layer takes its
// image off the map. Added with the port tests, batch 6, from
// MapML-OpenLayers test/templated-image-select.test.js: the link's
// <map-select name="style"> fills the STYLES of the request, and choosing
// another option in the layer control fetches the image of the view again
// with it (docs/CONTRACT.md, "Select elements").
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';
import {
  trackRequests,
  mapPixels,
  countDifferingPixels
} from '../../helpers/render.js';
import { openSelect } from '../../helpers/viewer.js';
import { open, viewer } from './general/open.js';

import isVisible from './general/isVisible.js';
import zoomLimit from './general/zoomLimit.js';
import extentProperty from './general/extentProperty.js';

let expectedPCRS = {
    topLeft: {
      horizontal: -6207743.103886206,
      vertical: 3952277.216154434
    },
    bottomRight: {
      horizontal: 3952277.216154434,
      vertical: -3362085.3441706896
    }
  },
  expectedGCRS = {
    topLeft: {
      horizontal: -136.9120743861578,
      vertical: 54.8100849543377
    },
    bottomRight: {
      horizontal: -6.267177352336376,
      vertical: 6.5831982143623975
    }
  };

test.describe('Playwright templatedImage Layer Tests', () => {
  isVisible.test('templatedImageLayer.html', 2, 2);
  zoomLimit.test('templatedImageLayer.html', 1, 0);
  extentProperty.test('templatedImageLayer.html', expectedPCRS, expectedGCRS);
});

const IMAGES = /\/images\/toporama_en\.jpg\?/;
const PROJECTIONS = {
  CBMTILE: { file: 'templatedImageLayer.html', crs: 'EPSG:3978' },
  OSMTILE: { file: 'templatedImageLayerOSMTILE.html', crs: 'EPSG:3857' }
};
// The middle of the map, clear of the controls.
const SIZE = 400;
// How far apart (in any channel) two captures of the same thing may be.
const TOLERANCE = 2;

// The map, once it has looked the same for a second.
async function steady(page) {
  let previous = null;
  let same = 0;
  for (let i = 0; i < 80; i++) {
    const current = await mapPixels(page, undefined, SIZE);
    same = previous?.equals(current) ? same + 1 : 0;
    if (same === 4) return current;
    previous = current;
    await page.waitForTimeout(250);
  }
  throw new Error('the map kept changing');
}

const centre = (page) =>
  viewer(page).evaluate((v) => {
    const { topLeft: tl, bottomRight: br } = v.extent;
    return [
      (tl.pcrs.horizontal + br.pcrs.horizontal) / 2,
      (tl.pcrs.vertical + br.pcrs.vertical) / 2
    ];
  });

// Press `key` on the focused map, and wait for the move and what it draws.
async function pan(page, key) {
  const before = await centre(page);
  await page.keyboard.press(key);
  await expect.poll(() => centre(page)).not.toEqual(before);
  return steady(page);
}

// Uncheck or check `label` in the layer control, then move the pointer off
// it, so the control closes.
async function toggle(page, label) {
  await viewer(page).getByTestId('layer-control').hover();
  await viewer(page)
    .getByTestId('layer-control')
    .getByRole('checkbox', { name: label, exact: true })
    .click();
  const box = await viewer(page).boundingBox();
  await page.mouse.move(box.x + 10, box.y + box.height / 2);
}

// The query parameters of an image request.
const params = (url) => Object.fromEntries(new URL(url).searchParams);

// The view's pcrs box [left, bottom, right, top], the map's size, and the
// size of a pixel on each axis.
const view = (page) =>
  viewer(page).evaluate((v) => {
    const { topLeft: tl, bottomRight: br } = v.extent;
    const { clientWidth: width, clientHeight: height } = v;
    return {
      width,
      height,
      bbox: [
        tl.pcrs.horizontal,
        br.pcrs.vertical,
        br.pcrs.horizontal,
        tl.pcrs.vertical
      ],
      pixel: [
        (br.pcrs.horizontal - tl.pcrs.horizontal) / width,
        (tl.pcrs.vertical - br.pcrs.vertical) / height
      ]
    };
  });

// The last image `requests` fetched is of the view, the map's size; its
// query parameters.
async function expectFetchedForView(page, requests) {
  await expect.poll(() => requests.urls.length).toBeGreaterThan(0);
  const { width, height, bbox, pixel } = await view(page);
  const request = params(requests.urls.at(-1));
  expect(+request.WIDTH).toBe(width);
  expect(+request.HEIGHT).toBe(height);
  const fetchedBbox = request.BBOX.split(',').map(Number);
  fetchedBbox.forEach((value, i) =>
    expect(
      Math.abs(value - bbox[i]),
      `BBOX ${fetchedBbox} is the view's ${bbox} to within a pixel`
    ).toBeLessThanOrEqual(pixel[i % 2])
  );
  return request;
}

// The real picture, half transparent, as a PNG.
async function translucentImage(page) {
  const png = await page.evaluate(async () => {
    const response = await fetch('/images/toporama_en.jpg');
    const image = await createImageBitmap(await response.blob());
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d');
    context.globalAlpha = 0.5;
    context.drawImage(image, 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  });
  return Buffer.from(png, 'base64');
}

for (const [projection, { file, crs }] of Object.entries(PROJECTIONS)) {
  test.describe(
    `Templated image layer (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);

      let requests;
      test.beforeEach(async ({ page }) => {
        requests = trackRequests(page, IMAGES);
        await open(page, file);
      });

      test("Fetches the image of the view, with the tref's other parameters", async ({
        page
      }) => {
        await steady(page);
        const request = await expectFetchedForView(page, requests);
        expect(request.CRS).toBe(crs);
        expect(request.m4h).toBe('t');
      });

      test('A <map-select> fills its variable in the image request, and choosing another option fetches the image again', async ({
        page
      }) => {
        await steady(page);
        expect((await expectFetchedForView(page, requests)).STYLES).toBe(
          'colour'
        );

        const next = trackRequests(
          page,
          /\/images\/toporama_en\.jpg\?.*STYLES=grey/
        );
        const style = await openSelect(viewer(page), {
          layer: 'Toporama',
          extent: 'Toporama image',
          name: 'style'
        });
        await style.selectOption('grey');
        expect((await expectFetchedForView(page, next)).STYLES).toBe('grey');
      });

      test('Templated image layer position when turn it off then on', async ({
        page
      }) => {
        await steady(page);
        await page.keyboard.press('Tab');
        for (let i = 0; i < 5; ++i) await pan(page, 'ArrowUp');
        const panned = await steady(page);
        await expectFetchedForView(page, requests);

        await toggle(page, 'Toporama');
        const off = await steady(page);
        expect(
          await countDifferingPixels(page, off, panned, TOLERANCE),
          'the image is gone'
        ).toBeGreaterThan((SIZE * SIZE) / 2);

        await toggle(page, 'Toporama');
        const on = await steady(page);
        expect(
          await countDifferingPixels(page, on, panned, TOLERANCE),
          'the image is drawn over the view'
        ).toBe(0);
      });

      test('Templated image layer - remove previous image on moveend', async ({
        page
      }) => {
        const translucent = await translucentImage(page);
        await page.route(IMAGES, (route) =>
          route.fulfill({ contentType: 'image/png', body: translucent })
        );
        await open(page, file);
        const atLoad = await steady(page);
        requests.clear();

        await page.keyboard.press('Tab');
        for (const key of ['ArrowUp', 'ArrowLeft', 'ArrowDown']) {
          const fetched = new Set(requests.urls).size;
          await pan(page, key);
          expect(new Set(requests.urls).size, `${key} fetched`).toBe(
            fetched + 1
          );
        }
        const back = await pan(page, 'ArrowRight');
        expect(
          await countDifferingPixels(page, back, atLoad, TOLERANCE),
          'only the image of the view is drawn'
        ).toBe(0);
      });

      test('Removing the layer takes its image off the map', async ({
        page
      }) => {
        const drawn = await steady(page);
        const layer = viewer(page).locator(':scope > map-layer').first();
        await layer.evaluate((l) => (l.checked = false));
        const without = await steady(page);
        expect(
          await countDifferingPixels(page, without, drawn, TOLERANCE)
        ).toBeGreaterThan((SIZE * SIZE) / 2);
        await layer.evaluate((l) => (l.checked = true));
        expect(
          await countDifferingPixels(page, await steady(page), drawn, TOLERANCE)
        ).toBe(0);

        await layer.evaluate((l) => l.remove());
        expect(
          await countDifferingPixels(page, await steady(page), without, TOLERANCE)
        ).toBe(0);
      });
    }
  );
}
