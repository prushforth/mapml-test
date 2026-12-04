// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/mapml-viewer/mapml-viewer.test.js. Upstream ran in one
// persistent context where each test went on from the state the previous one
// left (the map's position, its controlslist, the layers pasted so far),
// slept after loading and moving, compared the extent exactly, read the
// attribution control through the private _map, found controls by Leaflet's
// control markup and menu items by position, and pasted from <textarea>s
// through the system clipboard. Those that read Leaflet internals (the
// attribution, Toggle Controls leaving controlslist's controls hidden, the
// search control's place among the controls) and zoomToExtent, filed under
// them, were quarantined as Leaflet-only.
//
// Here each test loads its own page (D4), in CBMTILE on upstream's fixture
// and again in OSMTILE on its counterpart, ../core/historyOSMTILE.html (D3),
// and waits for moves on map-moveend. The extent is checked as in
// core/mapElement.test.js, to within a pixel at the map's zoom: upstream's
// values in CBMTILE, MapML.js's in OSMTILE, and gcrs in OSMTILE only.
// zoomToExtent is checked against what MapML.js does (Leaflet's fitBounds):
// the zoom exactly, the centre to within a pixel. Controls are the contract's
// testids, judged by visibility, and Toggle Controls is the map menu's
// toggle-controls item. The search control's place is judged by where it is
// drawn: below zoom, above reload, in their column. Pasted text is written to
// the clipboard directly; upstream's https://example.com is answered by the
// test with an HTML page, so the test doesn't depend on the network.
// Upstream only counted layers, which a URL wrongly taken for a MapML
// document passes for a moment (its layer is added, fails to load and is
// removed), so each paste is judged by the layer it adds, once that is ready:
// a MapML URL's `src`, or GeoJSON's <map-feature>s. An invalid paste is left
// to settle for a second, as upstream did, and adds nothing; a valid paste
// after it still adds its layer.
//
// Added: a link whose JSON content-type has a parameter (charset), without
// a .json extension; zoomToExtent in OSMTILE stays within the layers' zoom
// range; the search control is hidden by default; Space scrolls the page
// when the map doesn't have focus, so its test can't pass because the page
// can't scroll.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';
import { expectControls } from '../../helpers/viewer.js';

// Per projection: the fixture; the zoom range of its layer; and where the
// map starts and where `zoomTo(...to)` takes it, as its zoom, one pixel
// there in metres (and in degrees, at the extent's top-left longitude and
// latitude), and the top-left of its extent in pcrs, gcrs, and tilematrix
// and tcrs at zoom 0. `zero` is one pixel at zoom 0 in metres. `fits` are
// zoomToExtent's boxes, and where MapML.js takes the map for each: its zoom,
// one pixel there in metres, and its centre.
//
// gcrs is checked in OSMTILE only: in CBMTILE (Lambert conformal conic),
// MapML.js's top-left longitude and latitude are those of two other corners
// (see core/mapElement.test.js).
const PROJECTIONS = {
  CBMTILE: {
    file: 'mapml-viewer.html',
    zooms: { minZoom: 0, maxZoom: 25 },
    zero: 38364.660062653464,
    // upstream's
    start: {
      zoom: 0,
      pixel: 38364.660062653464,
      pcrs: { horizontal: -9373489.01871137, vertical: 11303798.154262971 },
      tilematrix: { horizontal: 2.57421875, vertical: 2.8515625 },
      tcrs: { horizontal: 659, vertical: 730 }
    },
    moved: {
      to: [81, -63, 1],
      zoom: 1,
      pixel: 22489.62831258996,
      pcrs: { horizontal: -5059449.140631609, vertical: 10388337.990009308 },
      tilematrix: {
        horizontal: 3.0134698275862073,
        vertical: 2.944773706896552
      },
      tcrs: { horizontal: 771.4482758620691, vertical: 753.8620689655173 }
    },
    // upstream's box; the rest measured on MapML.js
    fits: [
      {
        bbox: [-80, 43, -70, 48],
        zoom: 5,
        pixel: 2645.8386250105837,
        lat: 45.62377478278064,
        lon: -75.28001386938139
      }
    ]
  },
  OSMTILE: {
    file: 'historyOSMTILE.html',
    zooms: { minZoom: 2, maxZoom: 3 },
    zero: 156543.0339,
    // measured on MapML.js
    start: {
      zoom: 2,
      pixel: 39135.758475,
      degrees: { horizontal: 0.35, vertical: 0.18 },
      pcrs: { horizontal: -9783939.620502561, vertical: 8218509.281222152 },
      gcrs: { horizontal: -87.89062500000001, vertical: 59.17592824927138 },
      tilematrix: { horizontal: 0.255859375, vertical: 0.294921875 },
      tcrs: { horizontal: 65.5, vertical: 75.5 }
    },
    moved: {
      to: [60, -63, 3],
      zoom: 3,
      pixel: 19567.8792375,
      degrees: { horizontal: 0.18, vertical: 0.037 },
      pcrs: { horizontal: -11897270.578531114, vertical: 14264983.966692735 },
      gcrs: { horizontal: -106.875, vertical: 77.80477074199557 },
      tilematrix: { horizontal: 0.203125, vertical: 0.14404296875 },
      tcrs: { horizontal: 52, vertical: 36.875 }
    },
    // measured on MapML.js: the first box fits at zoom 2 but not 3; the
    // second (upstream's) would fit deeper, but the layer stops at zoom 3
    fits: [
      {
        bbox: [-130, 20, -30, 60],
        zoom: 2,
        pixel: 39135.758475,
        lat: 43.160177799818335,
        lon: -80
      },
      {
        bbox: [-80, 43, -70, 48],
        zoom: 3,
        pixel: 19567.8792375,
        lat: 45.55557337039955,
        lon: -75
      }
    ]
  }
};

// The attribution control's label, the locale's btnAttribution.
const ATTRIBUTION = 'Map data attribution';

// What upstream pasted, from its <textarea>s, and the layer each adds: a
// MapML URL is its `src`; GeoJSON (each of these has one feature) becomes
// inline <map-feature>s.
const PASTES = {
  geojson: {
    text: '{"type": "FeatureCollection","features": [{"type": "Feature","properties": {},"geometry": {"coordinates": [29.93926429273742,26.465501185936787],"type": "Point"}}]}',
    name: 'Paste geojson Layer to map using ctrl+v',
    layer: { src: null, features: 1 }
  },
  link: {
    text: 'http://localhost:30001/data/query/DouglasFir',
    name: 'Paste Link to map using ctrl+v',
    layer: { src: 'http://localhost:30001/data/query/DouglasFir', features: 0 }
  },
  geojsonContentType: {
    text: 'http://localhost:30001/data/query/geojsonFeature',
    name: 'Paste links with GeoJSON content-type to map using ctrl+v',
    layer: { src: null, features: 1 }
  },
  jsonContentType: {
    text: 'http://localhost:30001/data/query/geojsonPoint',
    name: 'Paste links with JSON content-type to map using ctrl+v',
    layer: { src: null, features: 1 }
  },
  jsonContentTypeCharset: {
    text: 'http://localhost:30001/data/query/geojsonPointCharset',
    name: 'Paste links with JSON content-type and charset to map using ctrl+v',
    layer: { src: null, features: 1 }
  },
  geojsonExt: {
    text: 'http://localhost:30001/data/query/geojsonFeature.geojson',
    name: 'Paste links with GeoJSON extension to map using ctrl+v',
    layer: { src: null, features: 1 }
  },
  jsonExt: {
    text: 'http://localhost:30001/data/query/geojsonPoint.json',
    name: 'Paste links with JSON extension to map using ctrl+v',
    layer: { src: null, features: 1 }
  }
};
const INVALID = {
  text: { text: 'asdasdasdadsasd', name: 'Paste Invalid text to map using ctrl+v' },
  link: { text: 'https://example.com', name: 'Paste Invalid link to map using ctrl+v' }
};

const MENU =
  '.mapml-contextmenu:not(.mapml-layer-menu):not(.mapml-extent-menu):not(#mapml-copy-submenu)';

const viewer = (page) => page.getByTestId('testviewer');
const control = (page, testid) => viewer(page).getByTestId(testid);

// Load the page and wait for its layer.
async function open(page, file) {
  await page.goto(file, { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
  await viewer(page).evaluate((v) => v.whenLayersReady());
}

// Run `action` and wait for the map to come to rest at `zoom`.
async function moved(page, action, zoom) {
  await viewer(page).evaluate((v, zoom) => {
    window.moved = new Promise((resolve) => {
      const done = () => {
        if (+v.zoom !== zoom) return;
        v.removeEventListener('map-moveend', done);
        resolve();
      };
      v.addEventListener('map-moveend', done);
    });
  }, zoom);
  await action();
  await page.evaluate(() => window.moved);
}

// The map's extent is `projection`'s, with its layer's zoom range, and its
// top-left is `expected`'s to within a pixel in each coordinate system it
// gives.
async function expectExtent(page, projection, expected) {
  const { zooms, zero } = PROJECTIONS[projection];
  const extent = await viewer(page).evaluate((v) => ({
    zoom: +v.zoom,
    projection: v.extent.projection,
    zooms: v.extent.zoom,
    topLeft: v.extent.topLeft
  }));
  expect(extent.zoom).toBe(expected.zoom);
  expect(extent.projection).toBe(projection);
  expect(extent.zooms).toEqual(zooms);
  // one pixel at the map's zoom, in each coordinate system
  const tcrsPixel = expected.pixel / zero;
  const tolerance = {
    pcrs: { horizontal: expected.pixel, vertical: expected.pixel },
    gcrs: expected.degrees,
    tilematrix: { horizontal: tcrsPixel / 256, vertical: tcrsPixel / 256 },
    tcrs: { horizontal: tcrsPixel, vertical: tcrsPixel }
  };
  for (const cs of Object.keys(tolerance)) {
    if (!expected[cs]) continue;
    let actual = extent.topLeft[cs];
    // tilematrix and tcrs are given for every zoom: upstream checked zoom 0
    if (Array.isArray(actual)) actual = actual[0];
    for (const axis of ['horizontal', 'vertical']) {
      expect(
        Math.abs(actual[axis] - expected[cs][axis]),
        `${cs} ${axis} ${actual[axis]}`
      ).toBeLessThanOrEqual(tolerance[cs][axis]);
    }
  }
}

// The map is centred on `lat`, `lon` to within `pixel` metres (a degree of
// latitude is 111 km, one of longitude that times the cosine of the
// latitude), at `zoom`.
async function expectCentre(page, { zoom, pixel, lat, lon }) {
  const at = await viewer(page).evaluate((v) => ({
    zoom: +v.zoom,
    lat: +v.lat,
    lon: +v.lon
  }));
  expect(at.zoom).toBe(zoom);
  const degree = 111320;
  expect(Math.abs(at.lat - lat), `lat ${at.lat}`).toBeLessThanOrEqual(
    pixel / degree
  );
  expect(Math.abs(at.lon - lon), `lon ${at.lon}`).toBeLessThanOrEqual(
    pixel / (degree * Math.cos((lat * Math.PI) / 180))
  );
}

const setControlsList = (page, value) =>
  viewer(page).evaluate((v, value) => {
    if (value === null) v.removeAttribute('controlslist');
    else v.setAttribute('controlslist', value);
  }, value);

// Choose the map menu's Toggle Controls with the mouse.
async function toggleControls(page) {
  await viewer(page).click({ button: 'right' });
  await viewer(page).locator(`${MENU} [data-id="toggle-controls"]`).click();
  await expect(viewer(page).locator(MENU)).toBeHidden();
}

const layerCount = (page) => viewer(page).evaluate((v) => v.layers.length);

// A paste added one layer, `expected`, which loads: a URL taken for a MapML
// document that isn't one is added, fails to load and is removed again, so
// counting layers alone isn't enough.
async function expectPasted(page, expected) {
  // pasting is asynchronous
  await expect.poll(() => layerCount(page)).toBe(2);
  const pasted = await viewer(page).evaluate(async (v) => {
    const layer = v.layers[v.layers.length - 1];
    await layer.whenReady();
    return {
      src: layer.getAttribute('src'),
      features: layer.querySelectorAll('map-feature').length
    };
  });
  expect(pasted).toEqual(expected);
}

// Paste `text` with Ctrl+V while the map has focus, as upstream did after
// copying it from a <textarea>.
async function pasteWithCtrlV(page, text) {
  await page.evaluate((text) => navigator.clipboard.writeText(text), text);
  await viewer(page).click();
  await page.keyboard.press('Control+v');
}

// Upstream's https://example.com, answered with an HTML page that a fetch
// from the test page may read.
async function routeExample(page) {
  await page.route('https://example.com/', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: '<!DOCTYPE html><title>Example Domain</title><p>Not a map.</p>'
    })
  );
}

for (const [projection, p] of Object.entries(PROJECTIONS)) {
  test.describe(
    `Playwright mapml-viewer Element Tests (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);
      test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

      test.beforeEach(async ({ page }) => {
        await open(page, p.file);
      });

      test("Ensure attribution control has role='group' aria-label='Map data attribution'", async ({
        page
      }) => {
        const attribution = control(page, 'attribution-control');
        await expect(attribution).toHaveAttribute('role', 'group');
        await expect(attribution).toHaveAttribute('aria-label', ATTRIBUTION);
      });

      test('Ensure attribution summary has a localized title tooltip', async ({
        page
      }) => {
        // the control's disclosure toggle
        const toggle = control(page, 'attribution-control').getByLabel(
          ATTRIBUTION,
          { exact: true }
        );
        await expect(toggle).toHaveAttribute('title', ATTRIBUTION);
        await expect(toggle).toHaveAttribute('aria-label', ATTRIBUTION);
      });

      test('Initial map element extent', async ({ page }) => {
        await expectExtent(page, projection, p.start);
      });

      test("Panned and zoomed initial map's extent", async ({ page }) => {
        await moved(
          page,
          () => viewer(page).evaluate((v, to) => v.zoomTo(...to), p.moved.to),
          p.moved.zoom
        );
        await expectExtent(page, projection, p.moved);
      });

      for (const fit of p.fits) {
        test(`zoomToExtent fits the map to the given bounds (${fit.bbox})`, async ({
          page
        }) => {
          // the map moves even where the zoom stays (OSMTILE's first box)
          await moved(
            page,
            () =>
              viewer(page).evaluate(
                (v, bbox) => v.zoomToExtent(...bbox),
                fit.bbox
              ),
            fit.zoom
          );
          await expectCentre(page, fit);
        });
      }

      test.describe('Attributes Tests', () => {
        const TRIO = { nozoom: 'zoom', noreload: 'reload', nofullscreen: 'fullscreen' };
        for (const [option, name] of Object.entries(TRIO)) {
          // the other two stay
          const expected = Object.fromEntries(
            Object.values(TRIO).map((n) => [n, n === name ? 'hidden' : 'shown'])
          );
          test.describe(`Controls List ${option} Attribute Tests`, () => {
            test(`${option} removes controls`, async ({ page }) => {
              await expectControls(page, {
                zoom: 'shown',
                reload: 'shown',
                fullscreen: 'shown'
              });
              await setControlsList(page, option);
              await expectControls(page, expected);
            });

            test("Toggle controls, controls aren't re-enabled", async ({
              page
            }) => {
              await setControlsList(page, option);
              await toggleControls(page);
              await expectControls(page, {
                zoom: 'hidden',
                reload: 'hidden',
                fullscreen: 'hidden'
              });
              await toggleControls(page);
              await expectControls(page, expected);
            });
          });
        }

        test.describe('Controls List nolayer Attribute Tests', () => {
          test('controlslist=nolayer removes layer control', async ({
            page
          }) => {
            await expectControls(page, { layer: 'shown' });
            await setControlsList(page, 'nolayer');
            await expectControls(page, { layer: 'hidden' });

            await toggleControls(page);
            await toggleControls(page);
            await expectControls(page, { zoom: 'shown', layer: 'hidden' });
          });
        });

        test.describe('Controls List search Attribute Tests', () => {
          test('controlslist=search shows search control', async ({ page }) => {
            await expectControls(page, { search: 'hidden' });
            await setControlsList(page, 'search');
            await expectControls(page, { search: 'shown' });
          });

          test('search control hidden when controlslist does not contain search', async ({
            page
          }) => {
            await setControlsList(page, 'search');
            await expectControls(page, { search: 'shown' });
            await setControlsList(page, 'noreload');
            await expectControls(page, { search: 'hidden', reload: 'hidden' });
          });

          test('search control persists after toggling controls', async ({
            page
          }) => {
            await setControlsList(page, 'search');
            await toggleControls(page);
            await expectControls(page, { search: 'hidden' });
            await toggleControls(page);
            await expectControls(page, { search: 'shown' });
          });

          test('controlsList property reflects search token', async ({
            page
          }) => {
            await setControlsList(page, 'search');
            expect(
              await viewer(page).evaluate((v) =>
                v.controlsList.contains('search')
              )
            ).toBe(true);
          });

          test('search control inserted between zoom and reload when controlslist="search" is added at runtime', async ({
            page
          }) => {
            // Upstream's regression: the search control, created when
            // controlslist="search" was first seen, went to the end of the
            // top-left corner (after fullscreen).
            await setControlsList(page, 'search');
            await expectControls(page, {
              zoom: 'shown',
              search: 'shown',
              reload: 'shown'
            });
            const box = async (testid) =>
              await control(page, testid).boundingBox();
            const zoom = await box('zoom-control');
            const search = await box('search-control');
            const reload = await box('reload-control');
            // one column, top to bottom: zoom, search, reload
            expect(search.y).toBeGreaterThanOrEqual(zoom.y + zoom.height);
            expect(search.y + search.height).toBeLessThanOrEqual(reload.y);
            const centre = (b) => b.x + b.width / 2;
            expect(centre(search)).toBeGreaterThan(zoom.x);
            expect(centre(search)).toBeLessThan(zoom.x + zoom.width);
            expect(centre(search)).toBeGreaterThan(reload.x);
            expect(centre(search)).toBeLessThan(reload.x + reload.width);
          });
        });
      });

      for (const { text, name, layer } of Object.values(PASTES)) {
        test(name, async ({ page }) => {
          await pasteWithCtrlV(page, text);
          await expectPasted(page, layer);
        });
      }

      for (const { text, name } of Object.values(INVALID)) {
        test(name, async ({ page }) => {
          await routeExample(page);
          await pasteWithCtrlV(page, text);
          // Nothing is added. Allow the paste to settle, as upstream did: a
          // link that isn't MapML is added, fails to load and is removed.
          await page.waitForTimeout(1000);
          await expect.poll(() => layerCount(page)).toBe(1);
          // and a valid paste after it still adds its layer, and only that
          await pasteWithCtrlV(page, PASTES.geojson.text);
          await expectPasted(page, PASTES.geojson.layer);
        });
      }

      test('Press spacebar when focus is on map', async ({ page }) => {
        // the page scrolls (the OSMTILE fixture fits the window)
        await page.evaluate(() => {
          const spacer = document.createElement('div');
          spacer.style.height = '3000px';
          document.body.appendChild(spacer);
        });
        const scrollY = () => page.evaluate(() => window.scrollY);
        await viewer(page).click();
        await page.keyboard.press('Space');
        // key scrolling is animated
        await page.waitForTimeout(300);
        expect(await scrollY()).toBe(0);

        // while the map doesn't have focus, Space scrolls the page
        await page.evaluate(() => document.activeElement?.blur());
        await page.keyboard.press('Space');
        await expect.poll(scrollY).toBeGreaterThan(0);
      });
    }
  );
}
