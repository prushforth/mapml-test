// Converted for all implementations (mapml-test docs/PLAN.md). Upstream:
// MapML.js test/e2e/core/popupTabNavigation.test.js. Upstream ran in one
// persistent context where each test started from the popup and focus the
// previous one left; it found the popup by Leaflet's .leaflet-popup, the
// focused feature by the `d` of Leaflet's SVG path, and its tooltip by
// counting the children of Leaflet's tooltip pane (so all but the last three
// were quarantined). Here each test loads its own page (D4), in CBMTILE on
// upstream's fixture and again in OSMTILE on a counterpart,
// popupTabNavigationOSMTILE.html (D3). Features are identified by their
// accessible names (popupTabNavigation.html's features gained a
// <map-featurecaption>), and the popup and tooltip are read through the
// contract (CONTRACT.md, "Feature popups" and "Feature focus stops").
// Remote tiles are not requested.
import { test, expect } from '@playwright/test';
import { requires } from '../../helpers/capabilities.js';

const PROJECTIONS = {
  CBMTILE: {
    file: 'popupTabNavigation.html',
    // the zoom tests start one zoom out from the page's, where the "Zoom to
    // here" links of all three features lead back to
    zoomedOut: 1,
    featureZoom: 2
  },
  OSMTILE: {
    file: 'popupTabNavigationOSMTILE.html',
    zoomedOut: 2,
    featureZoom: 3
  }
};

const SQUARE = 'Tilematrix square'; // nearest the map centre; its popup has a link
const TRAPEZOID = 'TCRS trapezoid'; // next after it
const POLYGON = 'PCRS polygon'; // no zoom attribute

const viewer = (page) => page.getByTestId('viewer');

async function open(page, file) {
  await page.route(/^https:\/\//, (route) => route.abort());
  await page.goto(file, { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
  await viewer(page).evaluate(async (map) => {
    // as upstream's first test did, for all that followed it
    document.getElementById('vector').removeAttribute('checked');
    document.getElementById('query').removeAttribute('checked');
    await map.whenLayersReady();
  });
}

// The name (aria-label, else title) of the element with focus, inside the
// viewer's shadow root.
const focusedName = (page) =>
  page.evaluate(() => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return (el.getAttribute('aria-label') ?? el.title)?.trim() || null;
  });

const tooltips = (page) =>
  viewer(page).locator('[role="tooltip"]').filter({ visible: true });

const popups = (page) =>
  viewer(page).locator('.mapml-popup-content').filter({ visible: true });

// the popup itself, which holds its content and its navigation bar
const dialogs = (page) =>
  viewer(page).getByRole('dialog').filter({ visible: true });

const button = (page, name) =>
  viewer(page).getByRole('button', { name }).filter({ visible: true });

// Tab onto the map, then onto the feature nearest its centre; then, if
// `name` is given, arrow down to the feature of that name.
async function tabToFeature(page, name = SQUARE) {
  await expect(
    viewer(page).getByRole('button', { name: SQUARE, exact: true })
  ).toBeAttached();
  await page.click('body');
  await page.keyboard.press('Tab'); // the map
  await page.keyboard.press('Tab'); // the nearest feature
  for (let i = 0; i < 3 && (await focusedName(page)) !== name; i++) {
    await page.keyboard.press('ArrowDown');
  }
  await expect.poll(() => focusedName(page)).toEqual(name);
}

// Turn the controls off from the map's context menu, as upstream did.
async function controlsOff(page) {
  await page.click('body');
  await page.keyboard.press('Tab'); // the map
  await page.keyboard.press('Shift+F10');
  await page.keyboard.press('t');
  await expect(viewer(page)).not.toHaveAttribute('controls');
}

// Focus is on the feature named `name`, which shows it in its tooltip, the
// only one.
async function expectFocus(page, name) {
  await expect.poll(() => focusedName(page)).toEqual(name);
  await expect(tooltips(page)).toHaveCount(1);
  await expect(tooltips(page)).toHaveText(name);
}

// The popup is closed and focus is restored to the feature from a
// setTimeout(0) scheduled on keydown; MapML.js only (re)opens the tooltip
// when the matching keyup reaches the feature. So, as upstream does, hold
// the key for a beat, like a real key press.
async function pressHeld(page, key) {
  await page.keyboard.down(key);
  await page.waitForTimeout(100);
  await page.keyboard.up(key);
}

// Open the popup of the focused feature, and wait for it to take focus.
async function openPopup(page) {
  await page.keyboard.press('Enter');
  await expect(popups(page)).toHaveCount(1);
  await expect(popups(page)).toBeFocused();
}

for (const [projection, config] of Object.entries(PROJECTIONS)) {
  test.describe(
    `Playwright Keyboard Navigation + Query Layer Tests (${projection})`,
    { tag: `@${projection}` },
    () => {
      requires(test, projection);

      test.beforeEach(async ({ page }) => {
        await open(page, config.file);
      });

      test.describe('Feature Popup Tab Navigation Tests', () => {
        test('Inline features popup focus order', async ({ page }) => {
          await tabToFeature(page);
          await openPopup(page); // the popup with a link in it
          // (moved in from MapML-OpenLayers test/feature-a11y.test.js and
          // MapML-MapLibre tests/map-feature.spec.ts: a feature's popup
          // counts itself as the one feature it shows)
          await expect(dialogs(page)).toHaveCount(1);
          await expect(dialogs(page)).toContainText('1/1');

          await page.keyboard.press('Tab'); // focus link
          // there are 2 copies of the testid (the <map-properties> and the
          // popup's), so we scope relative to the popup
          await expect(popups(page).getByTestId('anchor')).toBeFocused();

          await page.keyboard.press('Tab'); // focus on "zoom to here" link
          await expect(
            viewer(page).getByRole('link', { name: 'Zoom to here' })
          ).toBeFocused();

          for (const name of [
            'Focus Map', // |<
            'Previous Feature', // <
            'Next Feature', // >
            'Focus Controls', // >|
            'Close popup' // X
          ]) {
            await page.keyboard.press('Tab');
            await expect(button(page, name)).toBeFocused();
          }
        });

        test('Tab to next feature after tabbing out of popup', async ({
          page
        }) => {
          await tabToFeature(page);
          await openPopup(page);
          for (let i = 0; i < 7; i++) await page.keyboard.press('Tab');
          await expect(button(page, 'Close popup')).toBeFocused();

          await page.keyboard.press('Escape'); // focus back on feature
          await expect.poll(() => focusedName(page)).toEqual(SQUARE);
          await expect(popups(page)).toHaveCount(0);
          // upstream had to do this to get the tooltip back (MapML.js #681)
          await page.keyboard.press('Shift+Tab');
          await page.keyboard.press('Tab');
          await expectFocus(page, SQUARE);
        });

        test('Shift + Tab to current feature while popup open', async ({
          page
        }) => {
          await tabToFeature(page);
          await openPopup(page);
          await page.keyboard.press('Shift+Tab');
          await expectFocus(page, SQUARE);
          await expect(popups(page)).toHaveCount(0);
        });

        test('Previous feature button focuses previous feature', async ({
          page
        }) => {
          await tabToFeature(page, TRAPEZOID);
          await openPopup(page);
          await page.keyboard.press('Tab'); // focus zoomto link
          await page.keyboard.press('Tab'); // focus |< affordance
          await page.keyboard.press('Tab'); // focus < affordance
          await expect(button(page, 'Previous Feature')).toBeFocused();
          await page.keyboard.press('Enter');
          await expectFocus(page, SQUARE);
        });

        // Added (moved in from MapML-OpenLayers test/feature-a11y.test.js and
        // MapML-MapLibre tests/map-feature.spec.ts): |< closes the popup and
        // focuses the map, not a feature.
        test('Focus Map button focuses the map', async ({ page }) => {
          await tabToFeature(page);
          await openPopup(page);
          for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
          await expect(button(page, 'Focus Map')).toBeFocused();
          await page.keyboard.press('Enter');
          await expect(popups(page)).toHaveCount(0);
          await expect
            .poll(() =>
              viewer(page).evaluate((v) => document.activeElement === v)
            )
            .toBe(true);
          expect([SQUARE, TRAPEZOID, POLYGON]).not.toContain(
            await focusedName(page)
          );
        });

        test('Tooltip appears after pressing esc key', async ({ page }) => {
          await tabToFeature(page);
          await openPopup(page);
          await pressHeld(page, 'Escape'); // focus back on feature
          await expectFocus(page, SQUARE);
          await expect(popups(page)).toHaveCount(0);
        });

        test('Tooltip appears after pressing enter on close button', async ({
          page
        }) => {
          await tabToFeature(page);
          await openPopup(page);
          for (let i = 0; i < 7; i++) await page.keyboard.press('Tab');
          await expect(button(page, 'Close popup')).toBeFocused();
          await pressHeld(page, 'Enter');
          await expectFocus(page, SQUARE);
          await expect(popups(page)).toHaveCount(0);
        });

        test('Next feature button focuses next feature', async ({ page }) => {
          await tabToFeature(page);
          await openPopup(page); // popup with link
          for (let i = 0; i < 5; i++) await page.keyboard.press('Tab');
          await expect(button(page, 'Next Feature')).toBeFocused();
          await page.keyboard.press('Enter');
          await expectFocus(page, TRAPEZOID);
        });

        // Upstream's own test: with the controls off, the attribution is the
        // only control left. Upstream got there from the page the earlier
        // tests left, and its first steps (click the map, eight Tabs, Enter)
        // were what expanded the attribution; they are spelled out here.
        // Focus Controls goes to the controls' first focus stop, where Tab
        // from the features goes: the attribution's toggle. (Upstream
        // expected the first link inside the expanded attribution, which is
        // where MapML.js's first visible <a> happened to be.)
        test('Focus Controls focuses the first <button> child in control div', async ({
          page
        }) => {
          await page.click('body');
          await page.keyboard.press('Tab'); // the map
          for (const name of [
            SQUARE,
            'Zoom in',
            'Zoom out',
            'Reload', // disabled, but a focus stop (CONTRACT.md, "Controls")
            'View fullscreen',
            'Layers',
            null, // the scale bar
            'Map data attribution'
          ]) {
            await page.keyboard.press('Tab');
            if (name) await expect.poll(() => focusedName(page)).toEqual(name);
          }
          await page.keyboard.press('Enter'); // expand the attribution
          await expect(
            viewer(page).getByText('Maps for HTML Community Group')
          ).toBeVisible();

          await controlsOff(page);
          await tabToFeature(page);
          await openPopup(page);
          for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
          await expect(button(page, 'Focus Controls')).toBeFocused();
          await page.keyboard.press('Enter');
          await expect
            .poll(() => focusedName(page))
            .toEqual('Map data attribution');
          await expect(popups(page)).toHaveCount(0);
        });

        // Added: the same with the attribution collapsed (MapML.js used to
        // lose focus to the page).
        test('Focus Controls focuses the collapsed attribution when the controls are off', async ({
          page
        }) => {
          await controlsOff(page);
          await tabToFeature(page);
          await openPopup(page);
          for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
          await expect(button(page, 'Focus Controls')).toBeFocused();
          await page.keyboard.press('Enter');
          await expect
            .poll(() => focusedName(page))
            .toEqual('Map data attribution');
          await expect(popups(page)).toHaveCount(0);
        });

        // Added: Tab out of the popup, from its close button, goes back to
        // the feature (MapML.js MapLayer.js focusFeature).
        test('Tab from the close button goes back to the feature', async ({
          page
        }) => {
          await tabToFeature(page);
          await openPopup(page);
          for (let i = 0; i < 7; i++) await page.keyboard.press('Tab');
          await expect(button(page, 'Close popup')).toBeFocused();
          await pressHeld(page, 'Tab');
          await expectFocus(page, SQUARE);
          await expect(popups(page)).toHaveCount(0);
        });

        // Upstream zoomed the map out (to test the second) and back in by
        // these links; here both start zoomed out, so each link has to move
        // the map.
        test.describe('Zoom to here', () => {
          test.beforeEach(async ({ page }) => {
            await viewer(page).getByTestId('zoom-out-button').click();
            await expect(viewer(page)).toHaveAttribute(
              'zoom',
              String(config.zoomedOut)
            );
          });

          async function followZoomLink(page, name) {
            await tabToFeature(page, name);
            await openPopup(page);
            const link = viewer(page).getByRole('link', {
              name: 'Zoom to here'
            });
            // the trapezoid's and polygon's popups have no link before it
            for (
              let i = 0;
              i < 2 && !(await link.evaluate((a) => a.matches(':focus')));
              i++
            ) {
              await page.keyboard.press('Tab');
            }
            await expect(link).toBeFocused();
            await page.keyboard.press('Enter');
          }

          test('Zoom link zooms to the zoom level = zoom attribute', async ({
            page
          }) => {
            await followZoomLink(page, SQUARE);
            await expect(viewer(page)).toHaveAttribute(
              'zoom',
              String(config.featureZoom)
            );
          });

          // Added: this feature would fit whole one zoom further in, so it
          // is its zoom attribute that decides.
          test('Zoom link zooms to the zoom attribute even where the feature fits further in', async ({
            page
          }) => {
            await followZoomLink(page, TRAPEZOID);
            await expect(viewer(page)).toHaveAttribute(
              'zoom',
              String(config.featureZoom)
            );
          });

          test('Zoom link zooms to the maximum zoom level that can show the feature completely when zoom attribute does not present', async ({
            page
          }) => {
            await followZoomLink(page, POLYGON);
            await expect(viewer(page)).toHaveAttribute(
              'zoom',
              String(config.featureZoom)
            );
          });
        });
      });
    }
  );
}
