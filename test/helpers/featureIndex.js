// The feature index overlay, read through the contract (docs/CONTRACT.md,
// "Feature index overlay"): a reticle judged by visibility, and a live region
// that is visually hidden by the class mapml-screen-reader-output.
import { expect } from '@playwright/test';

export const RETICLE = '.mapml-feature-index-box';
export const OVERLAY = 'output.mapml-feature-index';
const SR_ONLY = /(^|\s)mapml-screen-reader-output(\s|$)/;

/**
 * Expect `viewer`'s reticle to be visible and its overlay's live region not
 * visually hidden (or, with `shown` false, the reverse).
 */
export async function expectOverlay(viewer, shown = true) {
  const reticle = viewer.locator(RETICLE);
  const overlay = viewer.locator(OVERLAY);
  if (shown) {
    await expect(reticle).toBeVisible();
    await expect(overlay).not.toHaveClass(SR_ONLY);
  } else {
    await expect(reticle).toBeHidden();
    await expect(overlay).toHaveClass(SR_ONLY);
  }
}
