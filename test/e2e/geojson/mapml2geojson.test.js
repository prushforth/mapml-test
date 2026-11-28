// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/geojson/mapml2geojson.test.js.
//
// The fixture's script converts each of its <map-layer>s with
// mapml2geojson() on window load; each test compares one result with the
// expected GeoJSON (docs/CONTRACT.md, "Feature elements"). Upstream ran in
// one persistent context; here each test loads its own page (D4). OSMTILE
// only, as upstream: the expected coordinates are OSMTILE's, and
// mapml2geojson() from CBMTILE is tested in core/mapFeature.
//
// Upstream's expected GeoJSON for 'map-geometrycollection wrapped in map-a'
// paired the coordinates wrongly (e.g. [-75.7249832, -75.7792282]), as
// MapML.js then did for <map-coordinates> that wrap across lines; it now
// pairs them as written.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';

// Upstream's tests, by the index of the layer they convert (#json<i>,
// expected in #exp<i>).
const LAYERS = [
  'Point Geometry',
  'Line Geometry',
  'Polygon Geometry with holes',
  'MultiPoint Geometry',
  'MultiLineString Geometry',
  'MultiPolygon Geometry',
  'Feature Collections',
  'Geometry Collection',
  'propertyFunction + bbox test',
  'transform is false',
  'map-geometrycollection wrapped in map-a'
];

test.describe('GeoJSON API - mapml2geojson', { tag: '@OSMTILE' }, () => {
  test.beforeEach(async ({ page }) => {
    requires(test, 'OSMTILE');
    await page.goto('mapml2geojson.html', { waitUntil: 'networkidle' });
    await page.waitForLoadState('load');
  });

  LAYERS.forEach((name, i) => {
    test(name, async ({ page }) => {
      const out = await page.$eval(`body > p#json${i}`, (p) =>
        JSON.parse(p.innerHTML)
      );
      const exp = await page.$eval(`body > p#exp${i}`, (p) =>
        JSON.parse(p.innerHTML)
      );
      expect(out).toEqual(exp);
    });
  });

  test('M.mapml2geojson public API method exists and works', async ({
    page
  }) => {
    const geojsonPoint = await page.evaluate(() => {
      let layer = document.querySelector('[data-testid=point]');
      return M.mapml2geojson(layer);
    });
    expect(geojsonPoint.title).toEqual('Point Geometry');
  });
});
