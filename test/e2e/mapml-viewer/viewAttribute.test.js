// Written for all implementations (mapml-test docs/PLAN.md) from
// MapML-MapLibre's own tests of its `view` attribute: tests/view-modes.spec.ts,
// the `view="globe" is OSMTILE only` tests of tests/projection-viewer.spec.ts,
// and the globe tests of tests/wms-image.spec.ts and tests/wms-query.spec.ts.
// MapML.js has no such spec: `view`, `pitch` and `bearing` are
// MapML-MapLibre's, so those tests need the `view` capability (D3) and are
// skipped elsewhere (docs/CONTRACT.md, "View modes").
//
// The originals read MapLibre's map (`renderer.map`: its projection type,
// unproject(), loaded/idle and moveend) and the viewer's private history
// counters. Here a move is waited for with `map-moveend`, the camera is read
// from the viewer's `view`, `pitch` and `bearing`, the history is walked with
// back() and forward(), and the controls are found by their testids. Whether
// the globe is centred where the author said (the original unprojected the
// centre pixel) is judged by a marker drawn in a colour nothing else on the
// map has (D5), which also lets the same test check that an implementation
// without the capability draws the same markup as a flat map.
//
// Added: the compass control, which MapML-MapLibre's tests didn't cover.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { implSupports, requires } from '../../helpers/capabilities.js';
import { createViewer } from '../../helpers/viewer.js';
import { mapPixels, pixelsOfColour } from '../../helpers/render.js';

const viewer = (page) => page.getByTestId('viewer');
const viewButton = (page) =>
  viewer(page).getByTestId('view-control').getByRole('button');
const compassButton = (page) =>
  viewer(page).getByTestId('compass-control').getByRole('button');

async function open(page, file) {
  await page.goto(file, { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
  await viewer(page).evaluate((v) => v.whenLayersReady());
}

// A layer-less viewer built with `attrs`, in place of the fixture's.
async function openViewer(page, attrs) {
  await page.goto('viewAttribute.html', { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
  await page.evaluate(() => document.querySelector('mapml-viewer').remove());
  await createViewer(page, {
    'data-testid': 'viewer',
    style: 'width: 500px; height: 500px;',
    controls: '',
    ...attrs
  });
}

// Do `action` to the viewer and wait for the move it makes: setView(arg), set
// the `view` attribute or property to arg, or call back() / forward().
function act(page, action, arg) {
  return viewer(page).evaluate(
    (v, { action, arg }) =>
      new Promise((resolve) => {
        v.addEventListener('map-moveend', () => resolve(), { once: true });
        if (action === 'setView') v.setView(arg);
        else if (action === 'attribute') v.setAttribute('view', arg);
        else if (action === 'property') v.view = arg;
        else v[action]();
      }),
    { action, arg }
  );
}

const camera = (page) =>
  viewer(page).evaluate((v) => ({
    view: v.view,
    pitch: Math.round(v.pitch),
    bearing: Math.round(v.bearing),
    pitchAttribute: v.hasAttribute('pitch'),
    bearingAttribute: v.hasAttribute('bearing')
  }));

function warnings(page) {
  const seen = [];
  page.on('console', (msg) => {
    if (msg.type() === 'warning') seen.push(msg.text());
  });
  return seen;
}

test.describe('view attribute', { tag: '@view' }, () => {
  requires(test, 'view');

  test.beforeEach(async ({ page }) => {
    await open(page, 'viewAttribute.html');
  });

  test('the initial camera is the authored view, pitch and bearing', async ({
    page
  }) => {
    await expect(viewer(page)).toHaveAttribute('view', 'perspective');
    expect(await camera(page)).toMatchObject({
      view: 'perspective',
      pitch: 55,
      bearing: 20
    });
  });

  test('switching to map view flattens the camera and drops pitch and bearing', async ({
    page
  }) => {
    await act(page, 'setView', { view: 'map' });
    expect(await camera(page)).toEqual({
      view: 'map',
      pitch: 0,
      bearing: 0,
      pitchAttribute: false,
      bearingAttribute: false
    });
  });

  test('the view attribute and property are live', async ({ page }) => {
    await act(page, 'attribute', 'globe');
    expect((await camera(page)).view).toBe('globe');
    await expect(viewer(page)).toHaveAttribute('view', 'globe');

    // Switching into perspective tilts the camera to its default pitch.
    await act(page, 'property', 'perspective');
    expect(await camera(page)).toMatchObject({
      view: 'perspective',
      pitch: 60
    });
    await expect(viewer(page)).toHaveAttribute('view', 'perspective');
  });

  test('perspective view tilts to 60 degrees when no pitch is given', async ({
    page
  }) => {
    await act(page, 'setView', { view: 'map' });
    await act(page, 'setView', { view: 'perspective' });
    expect(await camera(page)).toMatchObject({
      view: 'perspective',
      pitch: 60
    });
  });

  test('each view switch is a history entry, and back and forward restore it', async ({
    page
  }) => {
    await act(page, 'setView', { view: 'globe' });
    await act(page, 'setView', { view: 'map' });
    await act(page, 'setView', { view: 'perspective' });

    await act(page, 'back');
    expect(await camera(page)).toMatchObject({ view: 'map', pitch: 0 });
    await act(page, 'back');
    expect((await camera(page)).view).toBe('globe');
    await act(page, 'back');
    // The first entry kept the authored pitch, not perspective's default.
    expect(await camera(page)).toMatchObject({
      view: 'perspective',
      pitch: 55,
      bearing: 20
    });

    // Going back recorded nothing, so forward retraces the same entries.
    await act(page, 'forward');
    expect((await camera(page)).view).toBe('globe');
    await act(page, 'forward');
    expect(await camera(page)).toMatchObject({ view: 'map', pitch: 0 });
    await act(page, 'forward');
    expect(await camera(page)).toMatchObject({
      view: 'perspective',
      pitch: 60
    });
  });

  test('the view and compass controls are opt-in', async ({ page }) => {
    await expect(viewer(page).getByTestId('view-control')).toBeVisible();
    await expect(viewer(page).getByTestId('compass-control')).toBeVisible();
    await viewer(page).evaluate((v) => v.setAttribute('controlslist', ''));
    await expect(viewer(page).getByTestId('view-control')).toBeHidden();
    await expect(viewer(page).getByTestId('compass-control')).toBeHidden();
  });

  test('the view control cycles perspective, map, globe, and names the next view', async ({
    page
  }) => {
    await expect(viewButton(page)).toHaveAccessibleName(
      'View: Perspective (Map)'
    );
    // force: a tilted or globe camera repaints continuously, so the button
    // never looks stable to Playwright.
    await viewButton(page).click({ force: true });
    await expect(viewer(page)).toHaveAttribute('view', 'map');
    await expect(viewButton(page)).toHaveAccessibleName('View: Map (Globe)');

    await viewButton(page).click({ force: true });
    await expect(viewer(page)).toHaveAttribute('view', 'globe');
    await expect(viewButton(page)).toHaveAccessibleName(
      'View: Globe (Perspective)'
    );

    await viewButton(page).click({ force: true });
    await expect(viewer(page)).toHaveAttribute('view', 'perspective');
  });

  test('the compass turns the map north-up and keeps its tilt', async ({
    page
  }) => {
    await expect(compassButton(page)).toHaveAccessibleName(
      'Reset bearing to north'
    );
    await compassButton(page).click({ force: true });
    await expect.poll(() => camera(page)).toMatchObject({
      view: 'perspective',
      pitch: 55,
      bearing: 0
    });
  });
});

test.describe('view attribute values', { tag: '@view' }, () => {
  requires(test, 'view');

  test('an unknown view warns and gives a map view', async ({ page }) => {
    const seen = warnings(page);
    await openViewer(page, { projection: 'OSMTILE', view: 'table' });
    expect(seen).toContainEqual(expect.stringMatching(/Undefined view: table/));
    expect((await camera(page)).view).toBe('map');
  });
});

test.describe('view="globe" is OSMTILE only', { tag: '@view' }, () => {
  requires(test, 'view');

  test('a CBMTILE globe view warns and draws a flat map', async ({ page }) => {
    requires(test, 'CBMTILE');
    const seen = warnings(page);
    await openViewer(page, { projection: 'CBMTILE', view: 'globe' });
    expect(seen).toContainEqual(
      expect.stringMatching(/view="globe" needs projection="OSMTILE"/)
    );
    expect((await camera(page)).view).toBe('map');
    expect(await viewer(page).evaluate((v) => v.projection)).toBe('CBMTILE');
  });

  test('switching an APSTILE map to globe keeps it flat', async ({ page }) => {
    requires(test, 'APSTILE');
    const seen = warnings(page);
    await openViewer(page, { projection: 'APSTILE' });
    await viewer(page).evaluate((v) => {
      v.view = 'globe';
    });
    expect(seen).toContainEqual(
      expect.stringMatching(/view="globe" needs projection="OSMTILE"/)
    );
    expect((await camera(page)).view).toBe('map');
    expect(await viewer(page).evaluate((v) => v.projection)).toBe('APSTILE');
  });

  test('outside OSMTILE the view control cycles map, perspective, map', async ({
    page
  }) => {
    requires(test, 'CBMTILE');
    await openViewer(page, { projection: 'CBMTILE', controlslist: 'view' });
    await expect(viewButton(page)).toHaveAccessibleName(
      'View: Map (Perspective)'
    );
    await viewButton(page).click({ force: true });
    await expect.poll(() => camera(page)).toMatchObject({
      view: 'perspective',
      pitch: 60
    });
    // A tilted camera works in a projection other than Web Mercator.
    expect(await viewer(page).evaluate((v) => v.projection)).toBe('CBMTILE');

    await viewButton(page).click({ force: true });
    await expect.poll(() => camera(page)).toMatchObject({
      view: 'map',
      pitch: 0
    });
  });
});

test.describe('the authored centre', () => {
  // The marker is a box around the authored centre, in rgb(255, 0, 255).
  const MAGENTA = [255, 0, 255];

  test('the map is centred where the author said', async ({ page }) => {
    await open(page, 'viewAttributeGlobe.html');
    await expect
      .poll(async () => {
        const capture = await mapPixels(page, '[data-testid="viewer"]', 40);
        return (await pixelsOfColour(page, capture, MAGENTA, 2)).length;
      })
      .toBeGreaterThan(0);
  });

  test('without the view capability, view="globe" and its controls are ignored', async ({
    page
  }) => {
    test.skip(implSupports('view'), 'the implementation has view modes');
    await open(page, 'viewAttributeGlobe.html');
    await expect(viewer(page).getByTestId('zoom-control')).toBeVisible();
    await expect(viewer(page).getByTestId('view-control')).toHaveCount(0);
    await expect(viewer(page).getByTestId('compass-control')).toHaveCount(0);
  });
});

test.describe('layer requests under a globe camera', { tag: '@view' }, () => {
  requires(test, 'view');

  // A real tile, as the fake WMS's image.
  const PNG = readFileSync(
    new URL('../data/tiles/osmtile/0/0/0.png', import.meta.url)
  );

  // The query parameters of each request to `host`.
  function requests(page, host) {
    const seen = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.host === host) seen.push(url.searchParams);
    });
    return seen;
  }

  test.beforeEach(async ({ page }) => {
    await page.route('https://wms-gcrs.example.test/**', (route) =>
      route.fulfill({ status: 200, contentType: 'image/png', body: PNG })
    );
    await page.route('https://wms-query.example.test/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<p>Feature</p>'
      })
    );
  });

  test('GetMap latitudes stay within the Web Mercator limit', async ({
    page
  }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    const getMap = requests(page, 'wms-gcrs.example.test');
    await open(page, 'viewAttributeWMS.html');
    await expect.poll(() => getMap.length).toBeGreaterThan(0);
    const before = getMap.length;

    // Zoomed right out, the globe shows the poles: its bounds run to ±90°.
    await act(page, 'setView', { view: 'globe', zoom: 0 });
    await expect.poll(() => getMap.length).toBeGreaterThan(before);
    const [, south, , north] = getMap
      .at(-1)
      .get('BBOX')
      .split(',')
      .map(Number);
    expect(north).toBeLessThanOrEqual(85.06);
    expect(south).toBeGreaterThanOrEqual(-85.06);
    // The image was placed: out-of-range corners make MapLibre throw.
    await page.waitForTimeout(200);
    expect(errors.filter((e) => /outside of bounds/i.test(e))).toEqual([]);
  });

  test('GetFeatureInfo i/j are the clicked point within the request bounds', async ({
    page
  }) => {
    const getFeatureInfo = requests(page, 'wms-query.example.test');
    await open(page, 'viewAttributeWMS.html');
    await act(page, 'setView', { view: 'globe' });

    // The centre of the map is at the viewer's lat/lon. The globe's bounds
    // are lopsided in Web Mercator (the north is stretched), so the middle
    // pixel of the screen is not the middle of the bounds.
    const centre = await viewer(page).evaluate((v) => ({
      lat: +v.lat,
      lon: +v.lon
    }));
    const box = await viewer(page).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => getFeatureInfo.length).toBeGreaterThan(0);

    // Where (I, J) is in (BBOX, WIDTH, HEIGHT), as a WMS server reads it.
    const params = getFeatureInfo.at(-1);
    const [west, south, east, north] = params
      .get('BBOX')
      .split(',')
      .map(Number);
    const easting =
      west + (+params.get('I') / +params.get('WIDTH')) * (east - west);
    const northing =
      north - (+params.get('J') / +params.get('HEIGHT')) * (north - south);
    const R = 6378137;
    const lon = (easting / R) * (180 / Math.PI);
    const lat =
      (2 * Math.atan(Math.exp(northing / R)) - Math.PI / 2) * (180 / Math.PI);
    expect(Math.abs(lon - centre.lon)).toBeLessThan(1);
    expect(Math.abs(lat - centre.lat)).toBeLessThan(1);
  });
});
