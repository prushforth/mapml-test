// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/mapml-viewer/mapml-viewerHeightAndWidthAttributes.test.js.
//
// Upstream's five tests shared one persistent context, the second reading the
// sizes the first had set. Each test now loads its own page (D4), in CBMTILE
// on upstream's fixtures and in OSMTILE on their *OSMTILE.html counterparts
// (D3). "Testing Validity of Width and Height Attributes" read the private
// viewer._container.style; the size is now judged by the element's computed
// style and box (D2). Upstream's two "Only ... Added" tests checked only that
// the attribute was set, and each set the other dimension than its title
// says; they now set the dimension their title names and check that it sizes
// the map while the other keeps the default object size.
//
// Added: the whole map is the attributes' size, not just the element's box
// (its extent, and its controls in the box's corners), and so is it after
// the window is resized; the `width` and `height` properties set the
// attributes, as an <img>'s do.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';
import { CONTROLS } from '../../helpers/viewer.js';

const FIXTURES = {
  CBMTILE: {
    attributes: 'mapml-viewerHeightAndWidthAttributes.html',
    window: 'windowSizeChange.html',
    none: 'noWidthAndHeight.html'
  },
  OSMTILE: {
    attributes: 'mapml-viewerHeightAndWidthAttributesOSMTILE.html',
    window: 'windowSizeChangeOSMTILE.html',
    none: 'noWidthAndHeightOSMTILE.html'
  }
};
// The default object size (docs/CONTRACT.md "Default object size"); the
// fixtures remove the border.
const DEFAULT = [300, 150];
const viewer = 'body > mapml-viewer';

async function load(page, fixture) {
  await page.goto(fixture, { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
  await page.locator(viewer).evaluate((v) => v.whenLayersReady());
}

// The viewer's size as its properties, attributes, computed style and box
// say, and its extent's size in pixels (tcrs units) at its zoom.
function size(page) {
  return page.locator(viewer).evaluate((v) => {
    const box = v.getBoundingClientRect();
    const style = getComputedStyle(v);
    const { topLeft, bottomRight } = v.extent;
    const zoom = +v.zoom;
    return {
      properties: [v.width, v.height],
      attributes: [v.getAttribute('width'), v.getAttribute('height')],
      style: [style.width, style.height],
      box: [box.width, box.height],
      extent: [
        Math.round(
          bottomRight.tcrs[zoom].horizontal - topLeft.tcrs[zoom].horizontal
        ),
        Math.round(
          bottomRight.tcrs[zoom].vertical - topLeft.tcrs[zoom].vertical
        )
      ]
    };
  });
}

// The map is [width, height] in every respect: properties, computed style,
// box and extent. Polled: an implementation may follow its element's size
// a frame later.
async function expectMapSize(page, [width, height]) {
  await expect
    .poll(async () => {
      const { properties, style, box, extent } = await size(page);
      return { properties, style, box, extent };
    })
    .toEqual({
      properties: [width, height],
      style: [`${width}px`, `${height}px`],
      box: [width, height],
      extent: [width, height]
    });
}

// The layer control is in the box's top right corner and the attribution
// in its bottom right one: the map's chrome follows its size.
async function expectControlsInCorners(page) {
  const host = await page.locator(viewer).boundingBox();
  const right = host.x + host.width;
  const bottom = host.y + host.height;
  const layer = await page.getByTestId(CONTROLS.layer).boundingBox();
  const attribution = await page
    .getByTestId(CONTROLS.attribution)
    .boundingBox();
  for (const [name, box] of [
    ['layer control', layer],
    ['attribution', attribution]
  ]) {
    expect(box.x + box.width, name).toBeLessThanOrEqual(right);
    expect(box.x + box.width, name).toBeGreaterThan(right - 20);
  }
  expect(layer.y).toBeLessThan(host.y + 20);
  expect(attribution.y + attribution.height).toBeLessThanOrEqual(bottom);
  expect(attribution.y + attribution.height).toBeGreaterThan(bottom - 20);
}

for (const [projection, fixtures] of Object.entries(FIXTURES)) {
  test.describe(
    `Adding Width and Height Attribute to mapml-viewer (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);

      test('Setting New Width and Height Attributes to mapml-viewer', async ({
        page
      }) => {
        await load(page, fixtures.attributes);
        await expectMapSize(page, [900, 800]);

        await page.locator(viewer).evaluate((v) => {
          v.setAttribute('width', '700');
          v.setAttribute('height', '700');
        });
        await expectMapSize(page, [700, 700]);
        await expectControlsInCorners(page);
      });

      test('Testing Validity of Width and Height Attributes', async ({
        page
      }) => {
        await load(page, fixtures.attributes);
        const { attributes, style } = await size(page);
        expect(attributes).toEqual(['900', '800']);
        expect(style).toEqual(attributes.map((a) => `${a}px`));
        await expectControlsInCorners(page);

        // The properties set the attributes.
        await page.locator(viewer).evaluate((v) => {
          v.width = 640;
          v.height = 320;
        });
        expect((await size(page)).attributes).toEqual(['640', '320']);
        await expectMapSize(page, [640, 320]);
        await expectControlsInCorners(page);
      });

      test('Map Property Dimension Match On Window Size Change', async ({
        page
      }) => {
        await load(page, fixtures.window);
        // The page's CSS makes the map fill the window.
        const { width, height } = page.viewportSize();
        await expectMapSize(page, [width, height]);

        await page.setViewportSize({ width: 300, height: 300 });
        await expectMapSize(page, [300, 300]);
        await expectControlsInCorners(page);
      });

      test('Only Width Added to A Map With No Width OR Height Attributes', async ({
        page
      }) => {
        await load(page, fixtures.none);
        expect((await size(page)).attributes).toEqual([null, null]);
        await expectMapSize(page, DEFAULT);

        await page
          .locator(viewer)
          .evaluate((v) => v.setAttribute('width', '500'));
        expect((await size(page)).attributes).toEqual(['500', null]);
        await expectMapSize(page, [500, DEFAULT[1]]);
      });

      test('Only Height Added to A Map With No Width OR Height Attributes', async ({
        page
      }) => {
        await load(page, fixtures.none);
        expect((await size(page)).attributes).toEqual([null, null]);
        await expectMapSize(page, DEFAULT);

        await page
          .locator(viewer)
          .evaluate((v) => v.setAttribute('height', '500'));
        expect((await size(page)).attributes).toEqual([null, '500']);
        await expectMapSize(page, [DEFAULT[0], 500]);
        await expectControlsInCorners(page);
      });
    }
  );
}
