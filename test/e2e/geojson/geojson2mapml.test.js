// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/geojson/geojson2mapml.test.js.
//
// The fixture's script converts GeoJSON with the viewer's geojson2mapml() on
// window load; each test compares one resulting <map-layer> with the
// expected markup in the fixture's <template>. The comparison includes what
// the layer then carries, as upstream's does: the Milk River layer, whose
// only feature is far outside the map, is disabled (docs/CONTRACT.md, "Link
// elements"). Upstream ran in one persistent context after a fixed sleep;
// here each test loads its own page (D4) and waits for the markup to settle.
// OSMTILE only, as upstream: the conversion writes GeoJSON's longitudes and
// latitudes as they are, and only names the projection.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';

// Upstream's tests, by the <map-layer> they compare (its index in the
// output and the expected <template>), and whether they compare the
// layer's outerHTML or its innerHTML.
const LAYERS = [
  ['Point Geometry (string json)', 'outerHTML'],
  ['Line Geometry', 'innerHTML'],
  ['Polygon Geometry', 'outerHTML'],
  ['MultiPoint Geometry', 'outerHTML'],
  ['MultiLineString Geometry', 'outerHTML'],
  ['MultiPolygon Geometry', 'outerHTML'],
  ['Geometry Collection', 'outerHTML'],
  ['Feature Collection', 'outerHTML'],
  ['BBOX, Options label, caption + properties string', 'outerHTML'],
  ['BBOX, Options label, caption + properties function', 'outerHTML'],
  ['Feature', 'outerHTML']
];

test.describe('GeoJSON API - geojson2mapml', { tag: '@OSMTILE' }, () => {
  test.beforeEach(async ({ page }) => {
    requires(test, 'OSMTILE');
    await page.goto('geojson2mapml.html', { waitUntil: 'networkidle' });
    await page.waitForLoadState('load');
    await page.getByTestId('map').evaluate((v) => v.whenLayersReady());
  });

  LAYERS.forEach(([name, property], i) => {
    test(name, async ({ page }) => {
      const exp = await page
        .locator('#expected')
        .evaluate(
          (node, { i, property }) =>
            node.content.querySelector(`map-layer:nth-child(${i + 1})`)[
              property
            ],
          { i, property }
        );
      await expect
        .poll(() =>
          page.$$eval(
            '#output > map-layer',
            (nodes, { i, property }) => nodes[i]?.[property],
            { i, property }
          )
        )
        .toEqual(exp);
    });
  });

  test('M.geojson2mapml public API method exists and works', async ({
    page
  }) => {
    const viewer = page.getByTestId('map');
    await viewer.evaluate((v) => {
      let l = M.geojson2mapml(point, {
        label: 'M.geojson2mapml public API method works'
      });
      v.appendChild(l);
      l.setAttribute('data-testid', 'test-layer');
    });
    const layer = page.getByTestId('test-layer');
    await layer.evaluate((l) => l.whenReady());
    await expect(layer).not.toHaveAttribute('disabled');
    await expect(layer).toHaveAttribute(
      'label',
      'M.geojson2mapml public API method works'
    );
  });
});
