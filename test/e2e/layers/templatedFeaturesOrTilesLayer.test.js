// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/layers/templatedFeaturesOrTilesLayer.test.js.
//
// templatedFeaturesOrTiles.html has one CBMTILE <mapml-viewer> with a
// <map-layer src="data/features-tiles-extents.mapml">. That document has four
// <map-feature>s, a <map-tile> and a <map-extent> whose
// <map-link rel="features"> fetches the same document again. The layer's
// shadow root holds all six; the link's holds the features and the tile but
// never the <map-extent>, which would fetch the document again, and so on
// without end (docs/CONTRACT.md, "Link elements").
//
// Upstream ran in one persistent context with slowMo, slept, and counted the
// two shadow roots. Each test now loads its own page (D4) and polls the
// counts. Added: the document is fetched twice (for the layer, and for its
// link's response) and no more, which is what the counts were guarding.
// MapML-MapLibre fetched it three times: a <map-layer src> in the page's
// markup fetched its document twice (fixed; MapML.js ignores the upgrade's
// initial src change, layer.js #hasConnected).
//
// Added, the <map-tile src> base (docs/CONTRACT.md, "Tile elements"): a
// relative src resolves against the tile's document, as a <map-link>'s href
// and tref do. The document's tile src was "data/cbmt/0/c3_r3.png", which
// only worked resolved against the page: MapML.js and MapML-OpenLayers did
// that, MapML-MapLibre resolved it against the document and got a 404. It is
// now "cbmt/0/c3_r3.png", right only against the document (/data/). Two more
// tests take a tile's document from another folder than the page and the
// link's own document (data/tiles/cbmt/tile-response.mapml, at /data/cbmt/),
// so only that document's URL resolves its tile: as a features response, and
// as a text/mapml tile.
//
// The spec stays in CBMTILE, upstream's fixture (D3): the document's features
// are in pcrs, tcrs and tilematrix coordinates of CBMTILE, and its tile is a
// CBMTILE tile.
//
// Supersedes MapML-MapLibre tests/link-features.spec.ts's "remote-mode graft
// filters out <map-extent> from the fetched fragment" test.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';
import { trackRequests } from '../../helpers/render.js';

const DOCUMENT = /\/features-tiles-extents\.mapml(\?|$)/;
const TILE = /\/c3_r3\.png$/;

const viewer = (page) => page.getByTestId('map');
const layer = (page) => page.getByTestId('test-layer');
const count = (locator, selector) =>
  locator.evaluate(
    (el, s) => el.shadowRoot?.querySelectorAll(s).length ?? 0,
    selector
  );

async function open(page, fixture) {
  const requests = trackRequests(page, /\.(png|mapml)(\?|$)/);
  await page.goto(fixture, { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
  await viewer(page).evaluate((v) => v.whenLayersReady());
  return requests;
}

// Every request for the tile is for `path`, and at least one was made.
async function expectTileFrom(page, requests, path) {
  await expect.poll(() => requests.count(TILE)).toBeGreaterThan(0);
  const expected = new URL(path, page.url()).href;
  expect(requests.urls.filter((url) => TILE.test(url))).toEqual(
    Array(requests.count(TILE)).fill(expected)
  );
  expect(requests.failed).toEqual([]);
}

test.describe('Tests to confirm that content cannot be recursively loaded @CBMTILE', () => {
  test.beforeEach(() => requires(test, 'CBMTILE'));

  test('Contents of features-tiles-extents.mapml copied to map-layer shadow root', async ({
    page
  }) => {
    await open(page, 'templatedFeaturesOrTiles.html');
    await expect
      .poll(() => count(layer(page), 'map-feature, map-tile, map-extent'))
      .toBe(6);
  });

  test('Contents of features-tiles-extents.mapml SELECTIVELY copied to map-link shadow root', async ({
    page
  }) => {
    await open(page, 'templatedFeaturesOrTiles.html');
    const link = page.getByTestId('test-link');
    await expect
      .poll(() => count(link, 'map-feature, map-tile'))
      .toBe(5);
    // Neither the <map-extent> nor so its <map-link> was copied again.
    expect(await count(link, 'map-extent, map-link')).toBe(0);
    await expect(link).toHaveCount(1);
  });

  test('features-tiles-extents.mapml is fetched for the layer and for its link, and no more', async ({
    page
  }) => {
    const requests = await open(page, 'templatedFeaturesOrTiles.html');
    await expect
      .poll(() => count(page.getByTestId('test-link'), 'map-feature'))
      .toBe(4);
    await expect.poll(() => requests.count(DOCUMENT)).toBe(2);
    // A recursive fetch would follow the response's graft: give it time to.
    await page.waitForTimeout(1000);
    expect(requests.count(DOCUMENT)).toBe(2);
  });

  test('A <map-tile src> in a layer document and in its link response is relative to the document', async ({
    page
  }) => {
    const requests = await open(page, 'templatedFeaturesOrTiles.html');
    await expectTileFrom(page, requests, '/data/cbmt/0/c3_r3.png');
  });

  test('A <map-tile src> in a features response is relative to the response', async ({
    page
  }) => {
    const requests = await open(
      page,
      'templatedFeaturesOrTilesResponseBase.html'
    );
    await expect
      .poll(() => count(page.getByTestId('test-link'), 'map-tile'))
      .toBe(1);
    await expectTileFrom(page, requests, '/data/cbmt/0/c3_r3.png');
  });

  test('A <map-tile src> in a text/mapml tile is relative to the tile', async ({
    page
  }) => {
    const requests = await open(page, 'templatedFeaturesOrTilesTileBase.html');
    await expectTileFrom(page, requests, '/data/cbmt/0/c3_r3.png');
  });
});
