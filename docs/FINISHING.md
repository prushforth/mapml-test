# Finishing the cross-port-tests branches

Every spec in `test/e2e` is converted (see [PORTING.md](../PORTING.md)). This
is what is left before the `cross-port-tests` branches can be merged and new
work started. Tick items off here as they land; per-test state stays in
[porting.json](../porting.json), not in this file.

## 1. The pending port-specific tests

Step 5 of [PLAN.md](PLAN.md)'s order of work. Each test ends up `deleted`
(with `supersededBy`), moved into a spec and then deleted, or `kept` (with a
reason), as in D1 and D6.

### 1a. Triage (read-only)

- [ ] Read every pending test, list what it asserts, and record in its
      porting.json `notes` which of these it falls into:
  - **superseded**: a converted spec already covers it; delete it;
  - **partly covered**: move the rest into the named spec(s), then delete;
  - **kept**: renderer internals or a unit test (D1), with the reason;
  - **blocked**: waits on an item in section 3 (name it).
- [ ] Group the tests into batches by the spec they feed, across both ports,
      and list the batches below.

Starting groups, by file name only (the triage replaces these):

| Group                      | MapML-OpenLayers `test/`                                                                                 | MapML-MapLibre `tests/`                                                                                                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Projections, alternates    | alternate-projection                                                                                     | inline-alternate, remote-alternate, projection-alternate, projection-layers, projection-sibling-extent, projection-viewer, maplibre-projection                                    |
| Remote layers, metadata    | remote-layer, remote-extent-layer-control, meta, layer-loadedmetadata, legend                            | remote-layer, extent-derivation, map-extent                                                                                                                                       |
| Styles                     | map-link-style, map-link-stylesheet                                                                      | map-link-style, map-link-stylesheet, map-link-ordering                                                                                                                            |
| Features, links, a11y      | feature, feature-a11y, feature-index, feature-interaction, map-a, map-a-subring, map-span-subring        | map-feature, map-a, crosshair, feature-index-control, mapml2geojson                                                                                                               |
| Image maps                 | map-area                                                                                                 | map-area                                                                                                                                                                          |
| `<map is="web-map">`       | web-map                                                                                                  | web-map                                                                                                                                                                           |
| Tiles, templated content   | static-tiles, templated-tiles, templated-tiles-bbox, templated-image-select, text-mapml-tiles, spearfish | raster-tiles, link-tile-mapml, link-features, link-features-tiles, spearfish-wms-mapml-tile, wms-image, wms-query, wms-tile, wms-tile-mapml, wms-tile-query, disabled-out-of-view |
| Controls, chrome, keyboard | attribution, keyboard, layer-control, smoke                                                              | attribution, i18n, layer-context-menu, layer-reorder, smoke, view-attrs-reflect                                                                                                   |

### 1b. Batches

One batch at a time, following steps 5 to 9 of the per-spec routine: move
what's missing into the spec, run it on all three, delete or keep the port
tests, update porting.json, commit (after asking) with
`cross-port: port tests — <group>`.

- [ ] _(batches listed here after the triage)_

### 1c. Records

- [ ] MapML-MapLibre `tests/projection-degraded-extent.spec.ts` is `pending`
      and `missing`: the file is gone from MapML-MapLibre. Find what replaced
      it (git log), record it `deleted` or move the record.
- [ ] No `pending` entries left in porting.json; PORTING.md regenerated.

## 2. Known bugs quarantined with `test.fixme`

Each is either fixed (and the fixme removed) or recorded with a linked issue.

- [ ] MapML.js and MapML-OpenLayers: `mapml2geojson()` reads every coordinate
      as pcrs, whatever the feature's `cs`
      ([core/mapFeature.test.js](../test/e2e/core/mapFeature.test.js)). File
      the MapML.js issue and replace the `TODO(cross-port)` with its link.
- [ ] MapML.js closes a feature's popup when a `rel=features` link re-fetches
      ([core/popupTabNavigation.test.js](../test/e2e/core/popupTabNavigation.test.js)).
- [ ] MapML-MapLibre fades a feature's fill and outline separately, with no
      group opacity
      ([layers/multipleExtents.test.js](../test/e2e/layers/multipleExtents.test.js)).
- [ ] MapML-MapLibre's lng/lat camera can't centre the map past the CBMTILE
      pole ([core/history.test.js](../test/e2e/core/history.test.js)).

## 3. Open issues

The four issues in [OPEN-ISSUES.md](OPEN-ISSUES.md). Each one is decided
(recorded in [CONTRACT.md](CONTRACT.md)), then fixed on every
implementation's branch, then tested. Its section in OPEN-ISSUES.md is
removed once it's done.

- [ ] **2. WGS84's pcrs is defined as its gcrs** (do this first; 1's WGS84
      tests depend on it)
  - [ ] decided, CONTRACT.md
  - [ ] MapML.js · [ ] MapML-OpenLayers · [ ] MapML-MapLibre
  - [ ] spec (WGS84 `viewer.extent`, layer `extent`, view beyond ±180)
- [ ] **1. Location inputs with `units="gcrs"` are filled with pcrs values**
  - [ ] decided, CONTRACT.md
  - [ ] MapML.js · [ ] MapML-OpenLayers · [ ] MapML-MapLibre
  - [ ] spec (image, features, tile-box links in OSMTILE, CBMTILE, WGS84)
  - [ ] MapML-MapLibre `tests/wms-image.spec.ts` gcrs test moved into it
- [ ] **3. The tile a vector tile `tref`'s `{z}/{x}/{y}` name**
  - [ ] decided, CONTRACT.md
  - [ ] implementations brought into line
  - [ ] `templatedPMTilesMVTLayer` checks the tiles requested at zoom 12
- [ ] **4. Chrome that is English in every locale**
  - [ ] keys added to mapml-extension, with translations
  - [ ] `kbdFocusMap` French fixed upstream
  - [ ] MapML.js · [ ] MapML-OpenLayers · [ ] MapML-MapLibre
  - [ ] `mapml-viewer/localization` passes with no English left

## 4. Before merging

- [ ] Sections 1 to 3 done.
- [ ] Full unfiltered run of all three (`node scripts/run.mjs all`), all
      green, clean build ids in porting.json.
- [ ] Check MapML.js upstream for test changes since the baseline (D7).
