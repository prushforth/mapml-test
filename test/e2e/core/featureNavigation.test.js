// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/core/featureNavigation.test.js. Upstream ran in one
// persistent context where each test started from the page and focus the
// previous one left (the second checked the remote states layer and Tabbed at
// once, relying on the first test's sleeps for the layer to load; the fourth
// continued from the third's focus), and the first identified the focused
// feature by the `d` of Leaflet's SVG path and counted the children of
// Leaflet's tooltip pane (so it was quarantined). Here each test loads its own
// page (D4), in CBMTILE on upstream's fixtures and again in OSMTILE on
// counterparts, featureNavigationOSMTILE.html and
// ../layers/templatedFeaturesFilterOSMTILE.html (D3). Features are identified
// by their accessible names: two of featureNavigation.html's inline features
// gained a <map-featurecaption>, the third keeps the default name, "Feature".
// The tooltip is read through the contract (CONTRACT.md, "Feature focus
// stops"). Remote tiles are not requested.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';

const PROJECTIONS = {
  CBMTILE: {
    features: 'featureNavigation.html',
    restaurants: 'templatedFeaturesFilter.html',
    // The states after Massachusetts. In CBMTILE Maine's centre is 0.24px
    // nearer the map centre than Connecticut's, but MapML.js measures from
    // the centre of its whole-pixel bounds, about 0.4px off, which puts
    // Connecticut first; either order is right.
    afterMassachusetts: ['Connecticut', 'Maine'],
    tied: true,
    // the restaurants in view, nearest the map centre first
    restaurantStops: [
      'Sushi 88',
      'Phucket Royal',
      'Hareg Cafe & Variety',
      'The Prescott',
      'Banditos',
      'Hung Sum Restaurant'
    ]
  },
  OSMTILE: {
    features: 'featureNavigationOSMTILE.html',
    restaurants: 'templatedFeaturesFilterOSMTILE.html',
    afterMassachusetts: ['Connecticut', 'Maine'],
    tied: false,
    restaurantStops: [
      'Sushi 88',
      'Phucket Royal',
      'Hareg Cafe & Variety',
      'The Prescott'
    ]
  }
};

const viewer = (page) => page.locator('mapml-viewer');

async function open(page, file) {
  await page.route(/^https:\/\//, (route) => route.abort());
  await page.goto(file, { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
  await viewer(page).evaluate((map) => map.whenLayersReady());
}

// The accessible name and role of the element with focus, inside the
// viewer's shadow root.
const focused = (page) =>
  page.evaluate(() => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return {
      name: el.getAttribute('aria-label')?.trim() ?? null,
      role:
        el.getAttribute('role') ?? (el.tagName === 'BUTTON' ? 'button' : null)
    };
  });

const focusedName = async (page) => (await focused(page)).name;

const tooltips = (page) =>
  viewer(page).locator('[role="tooltip"]').filter({ visible: true });

// Tab onto the map, then onto the feature nearest its centre. Waits first for
// that feature (named `first`) to be a focus stop.
async function tabToFeatures(page, first) {
  await expect(
    viewer(page).getByRole('button', { name: first, exact: true })
  ).toBeAttached();
  await page.click('body');
  await page.keyboard.press('Tab'); // the map
  await page.keyboard.press('Tab'); // the nearest feature
}

// Focus is on the feature named `name`, which shows it in its tooltip, the
// only one.
async function expectFocus(page, name) {
  await expect.poll(() => focusedName(page)).toEqual(name);
  await expect(tooltips(page)).toHaveCount(1);
  await expect(tooltips(page)).toHaveText(name);
}

for (const [projection, config] of Object.entries(PROJECTIONS)) {
  test.describe(
    `Playwright Keyboard Navigation + Query Layer Tests (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);

      test.describe('Arrow Key Navigable Tests', () => {
        test('Tab focuses inline features', async ({ page }) => {
          await open(page, config.features);
          await tabToFeatures(page, 'Tilematrix square');
          await expectFocus(page, 'Tilematrix square');

          await page.keyboard.press('ArrowDown');
          await expectFocus(page, 'Feature'); // the tcrs polygon, uncaptioned
        });

        test('Tab focuses fetched features', async ({ page }) => {
          await open(page, config.features);
          await viewer(page).evaluate(async () => {
            const layer = document.getElementById('vector');
            layer.setAttribute('checked', '');
            await layer.whenReady();
          });
          await tabToFeatures(page, 'Vermont'); // features are sorted by distance from map centre
          await expectFocus(page, 'Vermont');
          await page.keyboard.press('ArrowDown'); // New York
          await page.keyboard.press('ArrowDown'); // New Hampshire
          await page.keyboard.press('ArrowDown'); // Massachusetts
          await expectFocus(page, 'Massachusetts');

          const next = [];
          for (let i = 0; i < 2; i++) {
            await page.keyboard.press('ArrowDown');
            next.push(await focusedName(page));
          }
          // spelling error https://en.wikipedia.org/wiki/Caractacus_Pott
          if (config.tied) {
            expect(next.toSorted()).toEqual(
              config.afterMassachusetts.toSorted()
            );
          } else {
            expect(next).toEqual(config.afterMassachusetts);
          }
        });

        test('When at last feature, arrow down goes to first feature', async ({
          page
        }) => {
          const stops = config.restaurantStops;
          await open(page, config.restaurants);
          await tabToFeatures(page, stops[0]);

          for (let i = 0; i < stops.length - 1; i++) {
            await page.keyboard.press('ArrowDown');
          }
          await expectFocus(page, stops.at(-1));

          await page.keyboard.press('ArrowDown');
          await expectFocus(page, stops[0]);
        });

        // Added: the reverse wrap (MapML.js geometry.js _handleFocus), moved
        // in from MapML-OpenLayers test/feature-a11y.test.js.
        test('When at first feature, arrow up goes to last feature', async ({
          page
        }) => {
          const stops = config.restaurantStops;
          await open(page, config.restaurants);
          await tabToFeatures(page, stops[0]);
          await expectFocus(page, stops[0]);

          await page.keyboard.press('ArrowUp');
          await expectFocus(page, stops.at(-1));
        });

        test('Center feature is always refocused', async ({ page }) => {
          const stops = config.restaurantStops;
          await open(page, config.restaurants);
          await tabToFeatures(page, stops[0]);
          await page.keyboard.press('ArrowDown');
          await page.keyboard.press('ArrowDown');
          // (by its tooltip: MapML.js names it from the caption's markup,
          // "Hareg Cafe &amp; Variety")
          await expect(tooltips(page)).toHaveCount(1);
          await expect(tooltips(page)).toHaveText(stops[2]);

          // Shift+Tab leaves the features for the map, where no tooltip shows
          await page.keyboard.press('Shift+Tab');
          await expect
            .poll(() => focused(page))
            .not.toHaveProperty('role', 'button');
          expect(
            await page.evaluate(
              () =>
                document.activeElement ===
                document.querySelector('mapml-viewer')
            )
          ).toBe(true);
          await expect(tooltips(page)).toHaveCount(0);

          await page.keyboard.press('Tab');
          await expectFocus(page, stops[0]);
        });
      });
    }
  );
}
