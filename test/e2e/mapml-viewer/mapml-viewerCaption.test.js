// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/mapml-viewer/mapml-viewerCaption.test.js. Upstream ran
// in one persistent context where each test went on from the captions the
// previous one had edited or removed, and read aria-label once, right after
// each change.
//
// Here each test loads its own page (D4), in CBMTILE on upstream's fixture
// and again in OSMTILE on its counterpart, mapml-viewerCaptionOSMTILE.html
// (D3), so a test that expects aria-label unchanged expects the fixture's
// first caption. A change to aria-label is waited for; a test that expects
// none reads it once the page has had time to react.
//
// Added, from MapML-OpenLayers test/map-caption.test.js and MapML-MapLibre
// tests/map-caption.spec.ts: a caption appended later doesn't name the map,
// and the author's aria-label is never replaced by a caption's, nor removed
// with it.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';

const FIXTURES = {
  CBMTILE: {
    file: 'mapml-viewerCaption.html',
    view: { zoom: 0, lat: 47, lon: -92 }
  },
  OSMTILE: {
    file: 'mapml-viewerCaptionOSMTILE.html',
    view: { zoom: 2, lat: 30, lon: 0 }
  }
};
// The fixture's first <map-caption>.
const CAPTION = 'This is a test for mapml-viewer';

async function load(page, file) {
  await page.goto(file, { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
  await page.evaluate(() =>
    document.querySelector('mapml-viewer').whenLayersReady()
  );
}

// Long enough for the captions and the viewer to react to a change (their
// MutationObservers and setTimeout(0)s), before checking they didn't.
const settle = (page) =>
  page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)));

for (const [projection, { file, view }] of Object.entries(FIXTURES)) {
  test.describe(
    `mapml-viewer map-captions (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);
      let viewer;
      test.beforeEach(async ({ page }) => {
        await load(page, file);
        viewer = page.locator('body > mapml-viewer');
        await expect(viewer).toHaveAttribute('aria-label', CAPTION);
      });

      test('Aria-label matches map-caption', async () => {
        await expect(viewer).toHaveAttribute('aria-label', CAPTION);
      });

      test('Changing first map-caption changes aria-label', async ({
        page
      }) => {
        await page.evaluate(
          () => (document.querySelector('map-caption').innerHTML = 'Testing 1')
        );
        await expect(viewer).toHaveAttribute('aria-label', 'Testing 1');
      });

      test("Changing not-first map-caption doesn't change aria-label", async ({
        page
      }) => {
        await page.evaluate(
          () => (document.getElementById('test2').innerHTML = 'Testing 2')
        );
        await settle(page);
        await expect(viewer).toHaveAttribute('aria-label', CAPTION);
      });

      test("Removing not-first map-caption doesn't remove aria-label", async ({
        page
      }) => {
        await page.evaluate(() => document.getElementById('test3').remove());
        await settle(page);
        await expect(viewer).toHaveAttribute('aria-label', CAPTION);
      });

      test('Removing first map-caption removes aria-label', async ({
        page
      }) => {
        // even though the other captions are still there
        await page.evaluate(() =>
          document.querySelector('map-caption').remove()
        );
        await expect(viewer).not.toHaveAttribute('aria-label');
        await expect(viewer.locator('map-caption')).not.toHaveCount(0);
      });

      test("Map Caption doesn't create aria-label on a layer", async ({
        page
      }) => {
        await expect(page.locator('map-layer')).not.toHaveAttribute(
          'aria-label'
        );
      });

      test("A map-caption appended later doesn't change aria-label", async ({
        page
      }) => {
        await page.evaluate(() => {
          const caption = document.createElement('map-caption');
          caption.textContent = 'Appended';
          document.querySelector('mapml-viewer').appendChild(caption);
        });
        await settle(page);
        await expect(viewer).toHaveAttribute('aria-label', CAPTION);
      });

      test("The author's aria-label is kept, and outlives the caption", async ({
        page
      }) => {
        await page.evaluate(
          async ({ projection, view }) => {
            const author = document.createElement('mapml-viewer');
            author.id = 'author';
            author.style.cssText = 'height: 300px; width: 300px;';
            for (const [name, value] of Object.entries({
              projection,
              ...view,
              'aria-label': "The author's label"
            })) {
              author.setAttribute(name, value);
            }
            author.innerHTML = '<map-caption>A caption</map-caption>';
            document.body.appendChild(author);
            await author.whenReady();
          },
          { projection, view }
        );
        const author = page.locator('#author');
        await settle(page);
        await expect(author).toHaveAttribute(
          'aria-label',
          "The author's label"
        );

        await author.locator('map-caption').evaluate((c) => c.remove());
        await settle(page);
        await expect(author).toHaveAttribute(
          'aria-label',
          "The author's label"
        );
      });
    }
  );
}
