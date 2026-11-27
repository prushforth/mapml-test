// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/core/featureLinks.test.js. Upstream ran in one persistent
// context where each test started from the map the previous one left (the
// second and third removed the first test's layer through Leaflet's layer
// control DOM, which is why they were quarantined), slept after every key
// press, and counted the map's child elements to see that a layer was added.
// Here each test loads its own page (D4), in CBMTILE on upstream's fixture
// and again in OSMTILE on a counterpart, featureLinksOSMTILE.html (D3), and
// reaches its feature from the initial view, so the second and third tests'
// ArrowDown counts are those of that view (upstream's 9 and 8 counted from
// where the first test left the map). A layer being added is read through
// the viewer's public layers and the new layer's label. Remote tiles are not
// requested: only the linked layers' documents matter here.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';

// Per projection: the fixture, the label of the layer each link adds (`zoom`:
// the one followed without inplace, `inplace`: with it), and where MapML.js
// zooms to the first: the map's zoom, its pcrs extent and one pixel there in
// metres.
const PROJECTIONS = {
  CBMTILE: {
    file: 'featureLinks.html',
    labels: {
      zoom: 'Canada Base Map - Geometry',
      inplace: 'Fire Danger (forecast)'
    },
    // upstream's extent, in gcrs: top left (-129.071567338887,
    // 36.4112695268206), bottom right (26.18468754289824, 2.850936151427951)
    zoomed: {
      zoom: 1,
      topLeft: { horizontal: -5486752.07857082, vertical: 6655059.690119375 },
      bottomRight: {
        horizontal: 5758062.077724159,
        vertical: -4589754.466175608
      },
      pixel: 22489.62831258996
    }
  },
  OSMTILE: {
    file: 'featureLinksOSMTILE.html',
    labels: {
      zoom: 'OpenStreetMap (test tiles, north-west)',
      inplace: 'OpenStreetMap (test tiles)'
    },
    // measured on MapML.js
    zoomed: {
      zoom: 1,
      topLeft: {
        horizontal: -29586633.412399746,
        vertical: 29586633.412399746
      },
      bottomRight: {
        horizontal: 9549125.069610499,
        vertical: -9549125.069610499
      },
      pixel: 78271.51695
    }
  }
};

const viewer = (page) => page.locator('body > map');

// Tab onto the map, Tab onto the nearest feature, then ArrowDown `n` times
// through the features and linked sub-parts in view, nearest the map centre
// first, as MapML.js orders them.
async function focusStop(page, n) {
  for (let i = 0; i < 2; i++) await page.keyboard.press('Tab');
  for (let i = 0; i < n; i++) await page.keyboard.press('ArrowDown');
}

// The role and accessible name of the element with focus, inside the
// viewer's shadow root.
const focused = (page) =>
  page.evaluate(() => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return {
      role: el.getAttribute('role'),
      name: el.getAttribute('aria-label')
    };
  });

// Press Enter and wait for the link to have been followed; returns the label
// of the layer it adds. Once the new layer is ready, MapML.js zooms to it
// (unless the link is inplace) and then returns focus to the map (the
// contract's "Feature index overlay"), so focus back on the map, inside the
// viewer and not on a stop, says the zoom is done. The layer's whenReady()
// can't say it: MapML.js's polls, and may resolve here before it does for
// the link, which then zooms up to 200ms later.
async function followLink(page) {
  await page.keyboard.press('Enter');
  await viewer(page).evaluate(async (map) => {
    const mapFocused = () => {
      let el = document.activeElement;
      while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
      const role =
        el?.getAttribute('role') ?? (el?.tagName === 'BUTTON' ? 'button' : null);
      return (
        map.matches(':focus-within') && role !== 'link' && role !== 'button'
      );
    };
    while (map.layers.length < 2 || !mapFocused()) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  });
  return viewer(page).evaluate(async (map) => {
    const layer = map.layers[map.layers.length - 1];
    await layer.whenReady();
    return layer.label;
  });
}

const layerCount = (page) => viewer(page).evaluate((map) => map.layers.length);

const extent = (page, cs) =>
  viewer(page).evaluate(
    (map, cs) => ({
      zoom: map.zoom,
      topLeft: map.extent.topLeft[cs],
      bottomRight: map.extent.bottomRight[cs]
    }),
    cs
  );

const CORNERS = ['topLeft', 'bottomRight'];
const AXES = ['horizontal', 'vertical'];

for (const [projection, config] of Object.entries(PROJECTIONS)) {
  test.describe(
    `Playwright Feature Links Tests (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);

      test.beforeEach(async ({ page }) => {
        await page.route(/^https:\/\//, (route) => route.abort());
        await page.goto(config.file, { waitUntil: 'networkidle' });
        await page.waitForLoadState('load');
        await viewer(page).evaluate((map) => map.whenLayersReady());
      });

      test.describe('Sub Part Link Tests', () => {
        test('Sub-point link adds new layer', async ({ page }) => {
          await focusStop(page, 3); // the point subpart of the 'Accessible Square' feature
          expect(await followLink(page)).toEqual(config.labels.zoom);
          expect(await layerCount(page)).toEqual(2);
        });

        test('Sub-point inplace link adds new layer, parent feature has separate link', async ({
          page
        }) => {
          await focusStop(page, 6); // the point of the 'Inplace' feature
          const extentBeforeLink = await extent(page, 'gcrs');
          expect(await followLink(page)).toEqual(config.labels.inplace);
          expect(await layerCount(page)).toEqual(2);
          const extentAfterLink = await extent(page, 'gcrs');
          for (const corner of CORNERS) {
            for (const axis of AXES) {
              expect(extentAfterLink[corner][axis]).toBeCloseTo(
                extentBeforeLink[corner][axis],
                6
              );
            }
          }
        });
      });

      test.describe('Main Part Link Tests', () => {
        test('Main part adds new layer', async ({ page }) => {
          await focusStop(page, 5); // the main part of the 'Inplace' feature
          expect(await focused(page)).toEqual({ role: 'link', name: 'Inplace' });
          expect(await followLink(page)).toEqual(config.labels.zoom);
          expect(await layerCount(page)).toEqual(2);
          // Upstream compared the extent's gcrs corners exactly. Leaflet
          // rounds its pixel origin to a whole pixel, which other renderers
          // needn't, so the map is checked to be at MapML.js's zoom with its
          // pcrs corners within a pixel of MapML.js's.
          const { zoom, pixel, ...expected } = config.zoomed;
          const actual = await extent(page, 'pcrs');
          expect(actual.zoom).toEqual(zoom);
          for (const corner of CORNERS) {
            for (const axis of AXES) {
              expect(
                Math.abs(actual[corner][axis] - expected[corner][axis])
              ).toBeLessThan(pixel);
            }
          }
        });
      });
    }
  );
}
