// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/elements/map-feature/map-feature-rendering.test.js.
//
// Upstream compared its zinger test's viewer with a Leaflet screenshot
// baseline, and (quarantined) judged a removed <map-feature> by Leaflet's
// private _featureLayer._container and _groupEl. Now both are judged by what
// the viewers paint (D5), compared only with other captures from the same run:
//
// - render-bug.html: a GeoServer polygon whose ring starts with its tile-clip
//   edges in a hidden <map-span class="bbox"> is drawn exactly like
//   #reference, the same polygon filled with no stroke plus a line along the
//   rest of its ring: no stray stroke (the "zinger"), and nothing along the
//   hidden edges. #closed, the polygon stroked all the way round, shows the
//   comparison would see them. OSMTILE only, as upstream; core/mapSpan covers
//   hidden spans in WGS84 too.
// - static-features.html (CBMTILE) and static-featuresOSMTILE.html: removing
//   a <map-feature> from the DOM erases its square and leaves the others as
//   they were; removing them all leaves the map as blank as with the layer
//   unchecked.
import { test, expect } from '@playwright/test';
import { requires } from '../../../helpers/capabilities.js';
import {
  differingPixels,
  mapPixels,
  pixelsOfColour,
  settledMapPixels
} from '../../../helpers/render.js';

// How far (0-255, in any channel) two pixels may differ and still be the
// same: MapLibre's GPU fill rounds differently by a level between markups
// that draw the same shape (see core/mapSpan).
const SAME = 2;

async function open(page, file) {
  await page.goto(file, { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
  await page.evaluate(() =>
    Promise.all(
      [...document.querySelectorAll('mapml-viewer')].map((v) =>
        v.whenLayersReady()
      )
    )
  );
}

test.describe('map-feature rendering tests', { tag: '@OSMTILE' }, () => {
  requires(test, 'OSMTILE');
  // Three 500px viewers side by side.
  test.use({ viewport: { width: 1600, height: 560 } });

  test('Test for zingers', async ({ page }) => {
    await open(page, 'render-bug.html');
    const SIZE = 200;
    const viewer = await settledMapPixels(page, '[data-testid=viewer]', SIZE);
    const reference = await settledMapPixels(
      page,
      '[data-testid=reference]',
      SIZE
    );
    // The polygon is drawn: its orange outline...
    expect(
      (await pixelsOfColour(page, viewer, [255, 165, 0], 64)).length,
      'orange pixels'
    ).toBeGreaterThan(0);
    // ...just as the fill and the line draw it.
    expect(
      (await differingPixels(page, viewer, reference, SAME)).length,
      'pixels differing from the fill and line'
    ).toBe(0);
    // Which isn't how it looks stroked all the way round.
    const closed = await settledMapPixels(page, '[data-testid=closed]', SIZE);
    expect(
      (await differingPixels(page, reference, closed, SAME)).length,
      'pixels differing from the closed polygon'
    ).toBeGreaterThan(0);
  });
});

const PROJECTIONS = {
  CBMTILE: 'static-features.html',
  OSMTILE: 'static-featuresOSMTILE.html'
};
// The captures: the middle 400px of the 500px viewer, which take in part of
// every square (the controls in them don't change).
const SIZE = 400;
// How far (CSS px) a square's drawing reaches past its edges: half its
// stroke, plus antialiasing and the border some viewers draw inside their box.
const MARGIN = 4;

for (const [projection, file] of Object.entries(PROJECTIONS)) {
  test.describe(
    `map-feature removal (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);

      test.beforeEach(async ({ page }) => {
        await open(page, file);
      });

      // The capture of the viewer once it has changed from `before` and
      // settled.
      async function changedPixels(page, before) {
        await expect
          .poll(async () =>
            (await mapPixels(page, '[data-testid=viewer]', SIZE)).equals(
              before
            )
          )
          .toBe(false);
        return settledMapPixels(page, '[data-testid=viewer]', SIZE);
      }

      // The map, captured with the inline layer unchecked, and checked again.
      async function blankPixels(page, drawn) {
        const layer = page.locator('map-layer').first();
        await layer.evaluate((l) => (l.checked = false));
        const blank = await changedPixels(page, drawn);
        await layer.evaluate((l) => (l.checked = true));
        await changedPixels(page, blank);
        return blank;
      }

      // Whether a point of a capture is within `margin` of a feature's
      // square, from the viewer's extent: the tilematrix coordinates of its
      // top-left corner at its zoom, and 256px tiles.
      async function squareOf(page, feature) {
        return page.locator('[data-testid=viewer]').evaluate(
          (v, { feature, SIZE }) => {
            const zoom = +v.zoom;
            const tl = v.extent.topLeft.tilematrix[zoom];
            const [x, y] = v
              .querySelectorAll('map-feature')
              [feature].querySelector('map-coordinates')
              .textContent.trim()
              .split(/\s+/)
              .map(Number);
            const offset = (v.clientWidth - SIZE) / 2;
            return {
              x: (x - tl.horizontal) * 256 - offset,
              y: (y - tl.vertical) * 256 - offset
            };
          },
          { feature, SIZE }
        );
      }
      const within = (square, margin) => ([x, y]) =>
        x >= square.x - margin &&
        x <= square.x + 256 + margin &&
        y >= square.y - margin &&
        y <= square.y + 256 + margin;

      test('removing a map-feature from DOM removes its rendering', async ({
        page
      }) => {
        const viewer = page.getByTestId('viewer');
        expect(
          await viewer.evaluate((v) => v.querySelectorAll('map-feature').length)
        ).toEqual(5);
        const before = await settledMapPixels(
          page,
          '[data-testid=viewer]',
          SIZE
        );
        const blank = await blankPixels(page, before);
        // upstream's first feature: its square's top-left corner
        const square = await squareOf(page, 0);

        await viewer.evaluate((v) => v.querySelector('map-feature').remove());
        expect(
          await viewer.evaluate((v) => v.querySelectorAll('map-feature').length)
        ).toEqual(4);
        const after = await changedPixels(page, before);
        // Only the removed square changed...
        const changed = await differingPixels(page, before, after, SAME);
        expect(changed.length, 'changed pixels').toBeGreaterThan(0);
        expect(
          changed.filter((p) => !within(square, MARGIN)(p)).length,
          'changed pixels outside the removed square'
        ).toBe(0);
        // ...and inside it nothing is left.
        expect(
          (await differingPixels(page, after, blank, SAME)).filter(
            within(square, -MARGIN)
          ).length,
          'pixels drawn inside the removed square'
        ).toBe(0);
      });

      test('removing last map-feature in a sequence removes rendering container', async ({
        page
      }) => {
        const viewer = page.getByTestId('viewer');
        const before = await settledMapPixels(
          page,
          '[data-testid=viewer]',
          SIZE
        );
        const blank = await blankPixels(page, before);
        expect(
          await viewer.evaluate((v) => {
            v.querySelectorAll('map-feature').forEach((el) => el.remove());
            return v.querySelectorAll('map-feature').length;
          })
        ).toEqual(0);
        const after = await changedPixels(page, before);
        expect(
          (await differingPixels(page, after, blank, SAME)).length,
          'pixels differing from the map with the layer unchecked'
        ).toBe(0);
      });
    }
  );
}
