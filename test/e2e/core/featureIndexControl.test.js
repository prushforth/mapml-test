// The controlslist="featureindex" control: a button that toggles the feature
// index overlay, and the viewer's featureindex attribute and featureIndex
// property behind it (docs/CONTRACT.md). It has no upstream original:
// MapML-MapLibre added the control and MapML-OpenLayers ported it; MapML.js
// switches the overlay on only through M.options.featureIndexOverlayOption,
// so it skips this spec (capability feature-index-control) until it has the
// control. Moved in from MapML-MapLibre tests/feature-index-control.spec.ts
// and MapML-OpenLayers test/feature-index.test.js; what the overlay lists is
// left to core/featureIndexOverlayResults.test.js. As in MapML.js, the
// overlay shows only while the map has focus, which the button hands back to
// it.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';
import { expectOverlay } from '../../helpers/featureIndex.js';

const PROJECTIONS = {
  CBMTILE: 'featureIndexControl.html',
  OSMTILE: 'featureIndexControlOSMTILE.html'
};

// Load the page (with `query`, e.g. '?preference') and wait for its layers.
async function open(page, file, query = '') {
  await page.goto(file + query);
  const viewer = page.locator('mapml-viewer');
  await viewer.evaluate((v) => v.whenLayersReady());
  return viewer;
}

const control = (viewer) => viewer.getByTestId('feature-index-control');
const button = (viewer) =>
  control(viewer).getByRole('button', { name: 'Feature index' });
const featureIndex = (viewer) => viewer.evaluate((v) => v.featureIndex);

for (const [projection, file] of Object.entries(PROJECTIONS)) {
  test.describe(
    `Feature index control (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection, 'feature-index-control');

      test('The control is shown only with the featureindex token', async ({
        page
      }) => {
        const viewer = await open(page, file);
        await expect(control(viewer)).toBeVisible();

        await viewer.evaluate((v) => v.setAttribute('controlslist', ''));
        await expect(control(viewer)).toBeHidden();

        await viewer.evaluate((v) =>
          v.setAttribute('controlslist', 'featureindex')
        );
        await expect(control(viewer)).toBeVisible();
      });

      test('The button is labelled and toggles aria-pressed', async ({
        page
      }) => {
        const viewer = await open(page, file);
        await expect(button(viewer)).toHaveAttribute(
          'aria-label',
          'Feature index'
        );
        await expect(button(viewer)).toHaveAttribute('aria-pressed', 'false');

        await button(viewer).click();
        await expect(button(viewer)).toHaveAttribute('aria-pressed', 'true');

        await button(viewer).click();
        await expect(button(viewer)).toHaveAttribute('aria-pressed', 'false');
      });

      test('The control is in the top right, below the static control', async ({
        page
      }) => {
        const viewer = await open(page, file);
        await viewer.evaluate((v) =>
          v.setAttribute('controlslist', 'static featureindex')
        );
        const staticControl = viewer.getByTestId('static-control');
        await expect(staticControl).toBeVisible();
        await expect(control(viewer)).toBeVisible();

        const map = await viewer.boundingBox();
        const below = await staticControl.boundingBox();
        const box = await control(viewer).boundingBox();
        expect(box.x + box.width / 2).toBeGreaterThan(map.x + map.width / 2);
        expect(box.y + box.height / 2).toBeLessThan(map.y + map.height / 2);
        expect(box.y).toBeGreaterThanOrEqual(below.y + below.height);
      });

      test('Clicking the button shows and hides the feature index overlay', async ({
        page
      }) => {
        const viewer = await open(page, file);
        await expectOverlay(viewer, false);
        expect(await featureIndex(viewer)).toBe(false);

        await button(viewer).click();
        await expectOverlay(viewer);
        expect(await featureIndex(viewer)).toBe(true);

        await button(viewer).click();
        await expectOverlay(viewer, false);
        expect(await featureIndex(viewer)).toBe(false);
      });

      test('The button does not add a featureindex attribute; one set later is reflected', async ({
        page
      }) => {
        const viewer = await open(page, file);
        await button(viewer).click();
        await expectOverlay(viewer);
        await expect(viewer).not.toHaveAttribute('featureindex');
        await button(viewer).click();
        await expectOverlay(viewer, false);

        // The map has focus (the button handed it back), so the overlay shows.
        await viewer.evaluate((v) => v.setAttribute('featureindex', ''));
        await expectOverlay(viewer);
        await expect(button(viewer)).toHaveAttribute('aria-pressed', 'true');

        await viewer.evaluate((v) => (v.featureIndex = false));
        await expect(viewer).not.toHaveAttribute('featureindex');
        await expectOverlay(viewer, false);
        await expect(button(viewer)).toHaveAttribute('aria-pressed', 'false');
      });

      test('A featureindex attribute turns the overlay on', async ({ page }) => {
        const viewer = await open(page, file, '?featureindex');
        expect(await featureIndex(viewer)).toBe(true);
        await expect(button(viewer)).toHaveAttribute('aria-pressed', 'true');
        // Shown once the map has focus.
        await expectOverlay(viewer, false);
        await page.keyboard.press('Tab');
        await expectOverlay(viewer);
      });

      test('A user preference forces the overlay on and disables the button', async ({
        page
      }) => {
        const viewer = await open(page, file, '?preference');
        expect(await featureIndex(viewer)).toBe(true);
        await expect(button(viewer)).toHaveAttribute('aria-pressed', 'true');
        await expect(button(viewer)).toBeDisabled();
        await expect(button(viewer)).toHaveAttribute('aria-disabled', 'true');
        await page.keyboard.press('Tab');
        await expectOverlay(viewer);

        // The preference can't be overridden from the map.
        await button(viewer).click({ force: true });
        await viewer.evaluate((v) => (v.featureIndex = false));
        expect(await featureIndex(viewer)).toBe(true);
        await expect(button(viewer)).toHaveAttribute('aria-pressed', 'true');
        await viewer.click();
        await expectOverlay(viewer);
      });
    }
  );
}
