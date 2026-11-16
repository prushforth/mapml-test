// Renderer-agnostic render probes for the cross-port suite.
//
// The ports disagree about which tiles they ask for, at what scale, and how
// they get them on screen (DOM <img> vs canvas), so a spec must not name any of
// that. Between them these probes cover what the upstream
// `.leaflet-tile-loaded` assertions were really after:
//
//   trackRequests - the layer is ACTIVE: it fetched its content, and it loaded
//   mapPixels     - something RENDERED: the map surface changed
//
// The tiles are the real ones under e2e/data/tiles, so a failing run's
// screenshot still looks like a map.
import { expect } from '@playwright/test';
import { ANY_VIEWER } from './viewer.js';

/** Record every layer resource response. Install before any layer is added. */
export function trackRequests(page, match = /\.(png|jpe?g|webp|mapml)(\?|$)/) {
  const responses = [];
  page.on('response', (res) => {
    if (match.test(res.url())) responses.push([res.url(), res.status()]);
  });
  return {
    get urls() {
      return responses.map(([url]) => url);
    },
    get failed() {
      return responses
        .filter(([, status]) => status >= 400)
        .map(([url]) => url);
    },
    count: (re) => responses.filter(([url]) => re.test(url)).length,
    clear: () => responses.splice(0)
  };
}

/**
 * The failed requests (`trackRequests().failed`) no renderer may have: every
 * one but a tile outside the view. Which tiles beyond the view a renderer asks
 * for is its business (MapML-MapLibre's CBMTILE re-gridding fetches a ring of
 * them, to have them when the map pans), and the test data covers the view
 * only. `tileOf(url)` reads a tile URL's `{ zoom, col, row }`, or returns null
 * for anything else; the view's tiles come from the viewer's
 * `extent.topLeft/bottomRight.tilematrix` at its zoom.
 */
export async function failedInView(page, failed, tileOf, selector = ANY_VIEWER) {
  const view = await page.locator(selector).evaluate((v) => {
    const zoom = +v.zoom;
    const tl = v.extent.topLeft.tilematrix[zoom];
    const br = v.extent.bottomRight.tilematrix[zoom];
    return {
      zoom,
      cols: [Math.floor(tl.horizontal), Math.ceil(br.horizontal) - 1],
      rows: [Math.floor(tl.vertical), Math.ceil(br.vertical) - 1]
    };
  });
  const within = (n, [lo, hi]) => n >= lo && n <= hi;
  return failed.filter((url) => {
    const tile = tileOf(url);
    return (
      tile === null ||
      (tile.zoom === view.zoom &&
        within(tile.col, view.cols) &&
        within(tile.row, view.rows))
    );
  });
}

/**
 * Screenshot of the middle of the map, clear of every control corner, as a
 * buffer to compare against another call. Not a snapshot assertion: the ports
 * never agree pixel for pixel, only on whether anything was drawn at all.
 */
export async function mapPixels(page, selector = ANY_VIEWER, size = 200) {
  const box = await page.locator(selector).boundingBox();
  return page.screenshot({
    clip: {
      x: box.x + (box.width - size) / 2,
      y: box.y + (box.height - size) / 2,
      width: size,
      height: size
    }
  });
}

/** Same, but waits for two identical captures, so a baseline is never mid-paint. */
export async function settledMapPixels(page, selector, size) {
  let previous = null;
  await expect
    .poll(async () => {
      const current = await mapPixels(page, selector, size);
      const settled = previous !== null && current.equals(previous);
      previous = current;
      return settled;
    })
    .toBe(true);
  return previous;
}

/**
 * The [r, g, b] of every pixel of a screenshot of `locator`, less `inset` CSS
 * px on each side (to keep clear of borders and rounded corners). For checking
 * the colours a control is drawn in, which the ports must match.
 */
export async function pixels(locator, inset = 0) {
  const png = await locator.screenshot();
  return locator.page().evaluate(
    async ({ b64, inset }) => {
      const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
      const image = await createImageBitmap(blob);
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      const k = Math.round(inset * devicePixelRatio);
      const { data } = context.getImageData(
        k,
        k,
        image.width - 2 * k,
        image.height - 2 * k
      );
      const out = [];
      for (let i = 0; i < data.length; i += 4) {
        out.push([data[i], data[i + 1], data[i + 2]]);
      }
      return out;
    },
    { b64: png.toString('base64'), inset }
  );
}
