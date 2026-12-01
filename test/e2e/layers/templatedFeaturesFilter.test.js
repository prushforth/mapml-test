// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/layers/templatedFeaturesFilter.test.js.
//
// templatedFeaturesFilter.html has a 500px square CBMTILE viewer at zoom 17 in
// Ottawa, with "Restaurants": a <map-extent> whose <map-select name="cuisine">
// (its first <map-option>, "All cuisines", selected, with value
// "restaurants"; the others with a label and only their text) fills the
// {cuisine} of a <map-link rel="features" tref="restaurants/{cuisine}.mapml">.
// restaurants.mapml has 8 restaurants, italian.mapml 1 of them (The
// Prescott). The spec runs again in OSMTILE (D3) on
// templatedFeaturesFilterOSMTILE.html, the same at zoom 15.
//
// Upstream ran in one persistent context, its first test's toHaveCount wasn't
// awaited (so it asserted nothing), and its third relied on the second, which
// opened the layer control through Leaflet's .leaflet-top.leaflet-right and
// was quarantined, to have opened the select. Each test now loads the page
// itself (D4) and opens the select as a user does, through the layer
// control's roles (docs/CONTRACT.md, "Select elements"). The features are
// counted in the link's shadow root ("Link elements"), and that the map draws
// the selection is judged by pixels (D5).
//
// Added, from MapML-MapLibre tests/map-select.spec.ts: the select is
// labelled with the <map-select>'s name; the link fetches once at load, with
// the selected option's value, and choosing another fetches with that one;
// choosing one leaves the select open. From MapML-OpenLayers
// test/templated-image-select.test.js: the arrow keys on the select choose an
// option, and don't pan the map.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';
import {
  countDifferingPixels,
  settledMapPixels,
  trackRequests
} from '../../helpers/render.js';

const PROJECTIONS = {
  CBMTILE: 'templatedFeaturesFilter.html',
  OSMTILE: 'templatedFeaturesFilterOSMTILE.html'
};

const VIEWER = 'mapml-viewer';
// Captures take the whole map (500px square), with the layer control closed.
const SIZE = 500;

const viewer = (page) => page.locator(VIEWER);
const link = (page) => page.locator('map-extent > map-link');
const featureCount = (page) =>
  link(page).evaluate(
    (l) => l.shadowRoot?.querySelectorAll('map-feature').length ?? 0
  );
const layerControl = (page) => viewer(page).getByTestId('layer-control');
const layerGroup = (page) =>
  layerControl(page).getByRole('group', { name: 'Restaurants', exact: true });
const extentGroup = (page) =>
  layerGroup(page).getByRole('group', { name: 'Sub-layer', exact: true });
const select = (page) =>
  extentGroup(page).getByRole('combobox', { name: 'cuisine', exact: true });

async function open(page, fixture) {
  await page.goto(fixture, { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
  await viewer(page).evaluate((v) => v.whenLayersReady());
}

async function pointerOff(page) {
  const box = await viewer(page).boundingBox();
  await page.mouse.move(box.x + box.width + 100, box.y + box.height / 2);
}

// Open the layer control (by hovering it), the layer's settings, the
// extent's settings and the select's details, as a user would. Settings
// buttons are found by their aria-expanded, not their (localized) titles.
async function openSelect(page) {
  if (!(await layerGroup(page).isVisible())) {
    await pointerOff(page);
    await layerControl(page).hover();
  }
  await expect(layerGroup(page)).toBeVisible();
  if (!(await extentGroup(page).isVisible())) {
    await layerGroup(page)
      .getByRole('button', { expanded: false })
      .first()
      .click();
  }
  await expect(extentGroup(page)).toBeVisible();
  if (!(await select(page).isVisible())) {
    const settings = extentGroup(page).getByRole('button', { expanded: false });
    if (await settings.count()) await settings.click();
    await extentGroup(page)
      .locator('summary')
      .filter({ hasText: 'cuisine' })
      .click();
  }
  await expect(select(page)).toBeVisible();
  return select(page);
}

// The layer control covers part of the map when open: move the pointer off
// the map, and focus off the control, to close it.
async function closeControl(page) {
  await page.evaluate(() => document.activeElement?.blur());
  await pointerOff(page);
  await expect(layerGroup(page)).toBeHidden();
}

for (const [projection, fixture] of Object.entries(PROJECTIONS)) {
  test.describe(
    `Simple query by select values without map extent filter tests (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);

      test('All features loaded at start', async ({ page }) => {
        const requests = trackRequests(page, /restaurants\/[^/]*\.mapml/);
        await open(page, fixture);
        await expect.poll(() => featureCount(page)).toBe(8);
        // The first fetch is for the selected option's value.
        expect(requests.urls.map((u) => new URL(u).pathname)).toEqual([
          '/restaurants/restaurants.mapml'
        ]);
      });

      test('User can select/filter features by category', async ({
        page
      }) => {
        const requests = trackRequests(page, /restaurants\/[^/]*\.mapml/);
        await open(page, fixture);
        await expect.poll(() => featureCount(page)).toBe(8);
        const all = await settledMapPixels(page, VIEWER, SIZE);

        const cuisine = await openSelect(page);
        await cuisine.selectOption('italian');
        await expect.poll(() => featureCount(page)).toBe(1);
        expect(new URL(requests.urls.at(-1)).pathname).toBe(
          '/restaurants/italian.mapml'
        );
        // The select stays open, with its value.
        await expect(cuisine).toBeVisible();
        await expect(cuisine).toHaveValue('italian');

        // The map draws the one restaurant instead of the eight...
        await closeControl(page);
        const italian = await settledMapPixels(page, VIEWER, SIZE);
        expect(await countDifferingPixels(page, all, italian)).toBeGreaterThan(
          0
        );

        // ...and the eight again when they are chosen again.
        await (await openSelect(page)).selectOption('restaurants');
        await expect.poll(() => featureCount(page)).toBe(8);
        await closeControl(page);
        await expect
          .poll(async () =>
            countDifferingPixels(
              page,
              all,
              await settledMapPixels(page, VIEWER, SIZE),
              2
            )
          )
          .toBe(0);
      });

      test('The arrow keys choose an option, keeping focus, without moving the map', async ({
        page
      }) => {
        await open(page, fixture);
        const centre = () =>
          viewer(page).evaluate((v) => [v.lat, v.lon, v.zoom]);
        const before = await centre();
        const cuisine = await openSelect(page);
        await cuisine.focus();
        await page.keyboard.press('ArrowDown');
        await expect(cuisine).toHaveValue('italian');
        await expect.poll(() => featureCount(page)).toBe(1);
        await expect(cuisine).toBeVisible();
        await expect(cuisine).toBeFocused();
        expect(await centre()).toEqual(before);
      });

      test('<map-select> <map-option> attributes are copied to layer control <option> elements', async ({
        page
      }) => {
        await open(page, fixture);
        const cuisine = await openSelect(page);
        const options = cuisine.locator('option');
        await expect(options).toHaveCount(7);
        const first = await options
          .nth(0)
          .evaluate((o) => ({
            selected: o.selected,
            label: o.label,
            value: o.value
          }));
        expect(first).toEqual({
          selected: true,
          label: 'All cuisines',
          value: 'restaurants'
        });
        expect(await options.nth(2).evaluate((o) => o.value)).toEqual(
          'african'
        );
        await expect(cuisine).toHaveValue('restaurants');
      });
    }
  );
}
