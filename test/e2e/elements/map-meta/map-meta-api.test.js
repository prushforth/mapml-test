// New for all implementations (mapml-test docs/PLAN.md, port tests batch 9),
// from MapML-OpenLayers test/meta.test.js: the <map-meta> element's API
// (CONTRACT.md "Meta elements: <map-meta>").
import { test, expect } from '@playwright/test';

test.describe('<map-meta> API', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('map-meta-api.html', { waitUntil: 'networkidle' });
    await page.waitForLoadState('load');
    await page.getByTestId('viewer').evaluate((v) => v.whenLayersReady());
  });

  test('<map-meta> is a defined element', async ({ page }) => {
    expect(
      await page
        .getByTestId('zoom-meta')
        .evaluate((m) => m.constructor === customElements.get('map-meta'))
    ).toBe(true);
  });

  test('name and content return their attributes', async ({ page }) => {
    const meta = await page
      .getByTestId('zoom-meta')
      .evaluate((m) => ({ name: m.name, content: m.content }));
    expect(meta).toEqual({ name: 'zoom', content: 'min=2,max=6' });
    const empty = await page.evaluate(() => {
      const m = document.createElement('map-meta');
      return { name: m.name, content: m.content };
    });
    expect(empty).toEqual({ name: null, content: null });
  });

  test('name sets the attribute to projection, extent, cs or zoom only', async ({
    page
  }) => {
    const names = await page.evaluate(() => {
      const m = document.createElement('map-meta');
      const set = (v) => {
        m.name = v;
        return m.getAttribute('name');
      };
      return [
        set('projection'),
        set('extent'),
        set('cs'),
        set('zoom'),
        set('not-a-name'),
        set('Zoom')
      ];
    });
    // An unknown name leaves the attribute as it was.
    expect(names).toEqual([
      'projection',
      'extent',
      'cs',
      'zoom',
      'zoom',
      'zoom'
    ]);
  });

  test('content sets the attribute; a cs meta takes only a coordinate system', async ({
    page
  }) => {
    const result = await page.getByTestId('cs-meta').evaluate((m) => {
      const set = (v) => {
        m.content = v;
        return m.getAttribute('content');
      };
      const cs = ['tcrs', 'tilematrix', 'pcrs', 'gcrs', 'map', 'tile'].map(set);
      const bogus = set('bogus');
      const zoom = document.createElement('map-meta');
      zoom.name = 'zoom';
      zoom.content = 'min=1,max=3';
      return { cs, bogus, zoom: zoom.getAttribute('content') };
    });
    expect(result.cs).toEqual([
      'tcrs',
      'tilematrix',
      'pcrs',
      'gcrs',
      'map',
      'tile'
    ]);
    // Rejected: the attribute keeps its last value.
    expect(result.bogus).toEqual('tile');
    expect(result.zoom).toEqual('min=1,max=3');
  });
});
