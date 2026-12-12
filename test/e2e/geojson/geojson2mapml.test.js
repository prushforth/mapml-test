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
// The fixture waits for the viewer's API (docs/CONTRACT.md, "Public API that
// specs may use") before converting, and the markup compared leaves out
// what a component framework adds (see markup() below).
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

// Layer i's outerHTML or innerHTML, in the output or the expected
// <template>, without what a component framework adds to the elements it
// upgrades: comment nodes, and a hydration class (Stencil, which
// gcds-ext-map is built with, marks each element class="hydrated"). The
// copy is made in a document of its own, where nothing is upgraded.
function markup({ i, property, expected }) {
  const layer = expected
    ? document
        .querySelector('#expected')
        .content.querySelector(`map-layer:nth-child(${i + 1})`)
    : document.querySelectorAll('#output > map-layer')[i];
  if (!layer) return undefined;
  const copy = document.implementation
    .createHTMLDocument('')
    .importNode(layer, true);
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_COMMENT);
  const comments = [];
  while (walker.nextNode()) comments.push(walker.currentNode);
  comments.forEach((c) => c.remove());
  for (const el of [copy, ...copy.querySelectorAll('*')]) {
    el.classList.remove('hydrated');
    if (el.getAttribute('class') === '') el.removeAttribute('class');
  }
  return copy[property];
}

test.describe('GeoJSON API - geojson2mapml', { tag: '@OSMTILE' }, () => {
  test.beforeEach(async ({ page }) => {
    requires(test, 'OSMTILE');
    await page.goto('geojson2mapml.html', { waitUntil: 'networkidle' });
    await page.waitForLoadState('load');
    await page.getByTestId('map').evaluate((v) => v.whenLayersReady());
  });

  LAYERS.forEach(([name, property], i) => {
    test(name, async ({ page }) => {
      const exp = await page.evaluate(markup, { i, property, expected: true });
      await expect
        .poll(() => page.evaluate(markup, { i, property, expected: false }))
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
