// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/mapml-viewer/mapml-viewerScale.test.js. Upstream ran in
// one persistent context: its first test zoomed in from 0 to 3 with the zoom
// in button, the second zoomed out from there to 1 (its comment says 0), and
// each read the scale bar's live region a second after pressing Enter.
//
// Here each test loads its own page (D4), in CBMTILE on upstream's fixture
// and in OSMTILE on its counterpart, mapml-viewerScaleOSMTILE.html (D3), and
// waits for map-moveend. The text is exact, as upstream's: every
// implementation measures and rounds the bar as MapML.js does (CONTRACT.md,
// "Scale bar"), and in CBMTILE, a conic projection, the scale varies across
// the view, so zoom 0 catches a bar measured anywhere but the map's left
// edge. Every reading also checks that the control's aria-label is the same
// text and that the bar is as long as the centimetres it announces. The
// values are upstream's where it had them, else measured on MapML.js.
//
// Added: zooming out to the layer's minimum, a move without a zoom, the
// imperial units of M.options.announceScale, the live region's role, and
// the scale announced again when the map is focused, from MapML-OpenLayers
// test/scale.test.js and MapML-MapLibre tests/scale.spec.ts and
// tests/viewer-scale-values.spec.ts.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';

const PROJECTIONS = {
  CBMTILE: {
    file: 'mapml-viewer.html',
    lat: 47,
    lon: -92,
    // by zoom, from the fixture's zoom 0
    metric: [
      '1.8 centimeters to 2000 kilometers',
      '2.6 centimeters to 2000 kilometers',
      '2.1 centimeters to 1000 kilometers',
      '1.7 centimeters to 500 kilometers'
    ],
    imperial: [
      '0.6 inches to 1000 miles',
      '0.8 inches to 1000 miles',
      '0.7 inches to 500 miles',
      '0.6 inches to 300 miles'
    ],
    moved: { lat: -25, lon: -131, text: '1.4 centimeters to 500 kilometers' }
  },
  OSMTILE: {
    file: 'mapml-viewerScaleOSMTILE.html',
    lat: 45,
    lon: 10,
    // by zoom, from the fixture's zoom 2, the layer's minimum
    metric: [
      '1.9 centimeters to 2000 kilometers',
      '1.9 centimeters to 1000 kilometers',
      '1.9 centimeters to 500 kilometers',
      '2.3 centimeters to 300 kilometers'
    ],
    imperial: [
      '0.6 inches to 1000 miles',
      '0.6 inches to 500 miles',
      '0.7 inches to 300 miles',
      '1 inches to 200 miles'
    ],
    moved: { lat: -32, lon: 10, text: '2.4 centimeters to 3000 kilometers' }
  }
};

const IMPERIAL = '{"announceScale":"imperial"}';

// Loads `file`. With `options`, the page's <map-options> becomes that JSON
// (merged into the fixture's own, if it has one) before the implementation
// reads it: a <map-options> has to be put in <head> by a script, since the
// parser moves one written there into <body>.
async function load(page, file, options) {
  if (options) {
    await page.route(`**/${file}`, async (route) => {
      const response = await route.fetch();
      const script = `<script>{
        const o = document.head.querySelector('map-options') ??
          document.head.appendChild(document.createElement('map-options'));
        o.innerHTML = JSON.stringify(
          Object.assign(JSON.parse(o.innerHTML || '{}'), ${options}));
      }</script>`;
      const body = (await response.text()).replace(
        '<script type="module"',
        `${script}<script type="module"`
      );
      await route.fulfill({ response, body });
    });
  }
  await page.goto(file, { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
  await page.getByTestId('testviewer').evaluate((v) => v.whenLayersReady());
}

const output = (page) => page.locator('.mapml-screen-reader-output-scale');

// The live region reads `text`, as does the control's aria-label, and the
// bar is as long as the distance it announces: as long as the control's box,
// less up to 6px of border and padding (MapML.js has 5, the others none),
// give or take the distance's rounding to a tenth. The bar may be animated to
// its new length (MapML-OpenLayers' is), so its length is waited for.
async function expectScale(page, text) {
  await expect(output(page)).toHaveText(text);
  const control = page.getByTestId('scale-control');
  await expect(control).toHaveAttribute('aria-label', text);
  const [distance, unit] = text.split(' ');
  const perUnit = await page.evaluate(
    (cm) => (96 * devicePixelRatio) / (cm ? 2.54 : 1),
    unit === 'centimeters'
  );
  const bar = +distance * perUnit;
  const rounding = 0.05 * perUnit;
  await expect
    .poll(async () => {
      const { width } = await control.boundingBox();
      return width >= bar - rounding && width <= bar + rounding + 6
        ? 'as long as announced'
        : `${width}px, announced ${bar}px`;
    })
    .toBe('as long as announced');
}

// Runs `act` and waits for the map-moveend it causes.
async function moved(page, act) {
  const moveend = page
    .getByTestId('testviewer')
    .evaluate(
      (v) =>
        new Promise((resolve) =>
          v.addEventListener('map-moveend', resolve, { once: true })
        )
    );
  await act();
  await moveend;
}

const zoomTo = (page, lat, lon, zoom) =>
  moved(page, () =>
    page
      .getByTestId('testviewer')
      .evaluate((v, [lat, lon, zoom]) => v.zoomTo(lat, lon, zoom), [
        lat,
        lon,
        zoom
      ])
  );

for (const [projection, p] of Object.entries(PROJECTIONS)) {
  test.describe(
    `mapml-viewer scale bar (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);
      // the fixture's zoom
      let start;

      test.beforeEach(async ({ page }) => {
        await load(page, p.file);
        start = +(await page.getByTestId('testviewer').getAttribute('zoom'));
      });

      test('Output values are correct during zoom in', async ({ page }) => {
        await expectScale(page, p.metric[0]);
        const zoomIn = page.getByTestId('zoom-in-button');
        await zoomIn.focus();
        for (let i = 1; i < p.metric.length; i++) {
          await moved(page, () => zoomIn.press('Enter'));
          await expect(page.getByTestId('testviewer')).toHaveAttribute(
            'zoom',
            `${start + i}`
          );
          await expectScale(page, p.metric[i]);
        }
      });

      test('Output values are correct during zoom out', async ({ page }) => {
        const last = p.metric.length - 1;
        await zoomTo(page, p.lat, p.lon, start + last);
        await expectScale(page, p.metric[last]);
        const zoomOut = page.getByTestId('zoom-out-button');
        await zoomOut.focus();
        for (let i = last - 1; i >= 0; i--) {
          await moved(page, () => zoomOut.press('Enter'));
          await expect(page.getByTestId('testviewer')).toHaveAttribute(
            'zoom',
            `${start + i}`
          );
          await expectScale(page, p.metric[i]);
        }
      });

      test('Output follows a move that keeps the zoom', async ({ page }) => {
        await expectScale(page, p.metric[0]);
        await zoomTo(page, p.moved.lat, p.moved.lon, start);
        await expectScale(page, p.moved.text);
      });

      test('The scale is announced again when the map is focused', async ({
        page
      }) => {
        await expectScale(page, p.metric[0]);
        await expect(output(page)).toHaveAttribute('role', 'status');
        await expect(output(page)).toHaveAttribute('aria-live', 'polite');
        await expect(output(page)).toHaveAttribute('aria-atomic', 'true');
        await expect(page.getByTestId('scale-control')).toHaveAttribute(
          'tabindex',
          '0'
        );
        // The live region is emptied, then given the text again, so that a
        // screen reader reads it out even though it hasn't changed.
        await output(page).evaluate((o) => {
          window.scaleTexts = [];
          new MutationObserver(() =>
            window.scaleTexts.push(o.textContent)
          ).observe(o, { childList: true, characterData: true, subtree: true });
        });
        await page.keyboard.press('Tab');
        await expect
          .poll(() => page.evaluate(() => window.scaleTexts))
          .toEqual(['', p.metric[0]]);
      });
    }
  );

  test.describe(
    `mapml-viewer scale bar, imperial (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);

      test('M.options.announceScale "imperial" gives inches and miles', async ({
        page
      }) => {
        await load(page, p.file, IMPERIAL);
        const start = +(await page
          .getByTestId('testviewer')
          .getAttribute('zoom'));
        await expectScale(page, p.imperial[0]);
        for (let i = 1; i < p.imperial.length; i++) {
          await zoomTo(page, p.lat, p.lon, start + i);
          await expectScale(page, p.imperial[i]);
        }
      });
    }
  );
}
