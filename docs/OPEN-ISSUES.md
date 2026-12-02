# Open issues to resolve before merging

Problems found while converting specs that are bigger than one conversion:
they need a decision, then a fix in every implementation, then a spec. Each
must be resolved (fixed, or decided and recorded in
[CONTRACT.md](CONTRACT.md)) before the `cross-port-tests` branches are
merged. Code references are at the commits named, so they can be found again
after the code moves.

## 1. Location inputs with `units="gcrs"` are filled with pcrs values

Found converting `layers/templatedImageLayer` (MapML.js `736cbb8`,
MapML-OpenLayers `bfed97b`, MapML-MapLibre `2f8f45d`).

**What happens.** A templated link's location inputs declare the coordinate
system they want (`units`) and the axis (`axis`). MapML.js sorts them into
left/right/top/bottom by axis and position, but treats `units="gcrs"` the
same as `units="pcrs"`, and fills all of them with pcrs values:

- `rel="image"`: `TemplatedImageLayer._setUpExtentTemplateVars`
  (`units === 'pcrs' || units === 'gcrs'`), then `getImageUrl` fills
  them with `_TCRSToPCRS` values.
- `rel="features"`: `TemplatedFeaturesOrTilesLayer._setUpTemplateVars`,
  the same test, filled with pcrs values.
- `rel="tile"` with a per-tile box (`units="tilematrix"`):
  `TemplatedTileLayer._setUpTileTemplateVars` files `axis="longitude"`
  with `easting`, and `axis="latitude"` with `northing`, using the pcrs
  min/max.

So in OSMTILE or CBMTILE, an input declared in degrees gets metres; a WMS
`CRS=EPSG:4326` GetMap gets a BBOX like `-16466370,3522218,...`. In WGS84
the bug is hidden, because there pcrs and gcrs values are equal (see 2).

**The implementations disagree.**

| Implementation   | `units="gcrs"` location inputs                                                                                                                                                     |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MapML.js         | pcrs values (above)                                                                                                                                                                |
| MapML-OpenLayers | pcrs values: ported 1:1 (`src/map-link.js` `_setUpExtentTemplateVars`, `src/mapml/layers/TemplatedFeaturesOrTilesLayer.js`), seen in its code, not yet run                         |
| MapML-MapLibre   | degrees: for images, `src/elements/map-link.ts` `buildViewSnapshot` (`gcrs`); for tile boxes, `#wmsTileUnits` and `src/renderer/mapLibreWmsProtocol.ts` `substituteWmsTileCorners` |

The web-map-doc `map-input` page (`docs/elements/input.md`, `units` and
`axis`) says `gcrs` coordinates are longitude and latitude, so MapML-MapLibre
follows the documentation and the other two don't.

**To decide.**

- What a gcrs box of the view (or of a tile) is. In OSMTILE the view's
  corners form a longitude/latitude rectangle. In CBMTILE (Lambert conformal
  conic) they don't: its top-left and top-right corners are at different
  latitudes. Either each input gets the corner its `position` names,
  converted, or the box is the longitude/latitude bounding box of the view
  (what a WMS `EPSG:4326` GetMap needs to cover the view). MapML-MapLibre
  converts the bottom-left and top-right corners of the view's pcrs box (in
  OSMTILE, MapLibre's `getBounds()`), which in CBMTILE is neither.
- Whether `axis="longitude"` under `units="tilematrix"` (tile boxes) means
  degrees, as its name says.
- Query links: MapML.js `QueryHandler` fills `longitude`/`latitude` click
  inputs with degrees (`tcrs2gcrs`). Check that their bbox inputs
  (`units="gcrs"` with a `position`) agree with whatever is decided here.

**To test.** One spec: the same image, features and per-tile-box tile links
with gcrs inputs, in OSMTILE, CBMTILE and WGS84, judging each request's BBOX
against `viewer.extent`'s gcrs corners (or their bounding box). Then move in
MapML-MapLibre's `tests/wms-image.spec.ts` 'GCRS variant sends BBOX in
longitude/latitude degrees', which waits on this (porting.json records it).

## 2. WGS84's pcrs is defined as its gcrs

**What happens.** MapML.js `src/mapml/GlobalM.js` defines `M.WGS84`'s pcrs
axes as `name: 'longitude'` and `name: 'latitude'`, with min/max read from
the gcrs axes (±180, ±90). MapML-OpenLayers' `src/mapml/GlobalM.js`
copies them; MapML-MapLibre's WGS84 support (`src/renderer/`) is to be
checked.

**Why it's wrong.** pcrs is a plane: its axes are `easting` and `northing`,
and it goes on past any projection's area of use (web-map-doc `input.md`,
`axis`: pcrs is an "infinite canvas"). For WGS84 the projection from gcrs
is the identity, so within ±180/±90 the pcrs values equal longitude and
latitude in degrees, but outside that range they are still pcrs positions,
just with no gcrs location. Calling the pcrs axes longitude and latitude,
and limiting them to gcrs bounds, mixes up the two systems. Issue 1 then
can't be seen in WGS84, which is the only projection where it was likely to
be noticed.

**To decide.**

- The WGS84 pcrs axes become `easting`/`northing`, with no gcrs bounds.
- What the extents that use them (a layer's or the map's `extent.*.pcrs`, a
  location input without `min`/`max`, which means the whole projection)
  become: the TCRS's bounds at zoom 0 (`origin` `[-180, 90]`, `bounds`
  `[-180,-90]..[180,90]` in `M.WGS84`) rather than gcrs's.
- What gcrs values a view beyond ±180 longitude or ±90 latitude reports
  (in `viewer.extent`, and in gcrs location inputs once 1 is fixed).
- Whether the WGS84 tile data in `test/e2e/data/tiles/wgs84` covers what
  the tests need.

**To test.** WGS84 tests of `viewer.extent` and a layer's `extent` (axis
names and values), and of a view panned beyond ±180, in the spec for 1 or
alongside the extent specs (`elements/map-extent`, `elements/map-layer`
`layer-extent`).

## Order

Fix 2's definitions first, or at least decide them, since 1's WGS84 tests
depend on them; 1 can otherwise be fixed on its own. Each fix follows the
routine in [PLAN.md](PLAN.md): contract first, then each implementation's
`cross-port-tests` branch, with the evidence D9 asks for.
