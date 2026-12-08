# Open issues to resolve before merging

Problems found while converting specs that are bigger than one conversion:
they need a decision, then a fix in every implementation, then a spec. Each
must be resolved (fixed, or decided and recorded in
[CONTRACT.md](CONTRACT.md)) before the `cross-port-tests` branches are
merged. Code references are at the commits named, so they can be found again
after the code moves.

## 3. The tile a vector tile `tref`'s `{z}`, `{x}`, `{y}` name

Found converting `layers/templatedPMTilesMVTLayer` (MapML.js `ab1bae3`,
MapML-OpenLayers `f37aafb`, MapML-MapLibre `2b2a4a3`).

**What happens.** At the same map zoom, over the same place, the
implementations fill a `<map-link rel="tile"
type="application/vnd.mapbox-vector-tile">`'s zoom, column and row inputs
differently. All three draw at the same scale; they ask for different tiles.
Measured with `templatedPMTilesMVTLayerCustomStyles.html` (map zoom 12,
`tref="…/{z}/{y}/{x}.mvt"`):

| Implementation   | Requests       | Why                                                                                                                                        |
| ---------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| MapML.js         | `11/740/433`…  | `src/mapml/layers/TemplatedPMTilesLayer.js` hands the template to protomaps-leaflet, whose tiles are 512px: tile zoom = map zoom − 1       |
| MapML-OpenLayers | `12/1481/866`… | `src/map-link.js` `_applyVectorTile` puts the source on the extent's MapML tile grid (256px): tile zoom = map zoom, the OSMTILE tilematrix |
| MapML-MapLibre   | `11/740/433`…  | `src/elements/map-link.ts` `#applyVectorTile`: a MapLibre vector source, 512px tiles by default                                            |

A pmtiles archive is read the same way by all three (512px tiles, from the
archive), so only `{z}/{x}/{y}` trefs differ.

**Which is right.** The spec defines `units="tilematrix"` inputs as the
TCRS's tiles, and OSMTILE's are 256px, so at map zoom 12 `{z}` is 12 and
`{x}`/`{y}` count 256px tiles: MapML-OpenLayers. The inputs' `min`/`max`
are written that way too (the custom fixture's column `min="55430"` is a
256px column at its zoom input's `value="18"`). But the vector tile world
(protomaps, MapLibre, most MVT servers' styles) assumes 512px tiles, and
MapML.js has always worked that way.

**To decide.**

- Whether a vector tile `tref`'s inputs are the TCRS tilematrix at the map's
  zoom (spec, MapML-OpenLayers), or 512px tiles a zoom lower (MapML.js,
  MapML-MapLibre); and whether an author needs a way to say which (e.g. a
  tile size on the link), as `tms` says which way rows count.
- What `min`/`max` on those inputs then mean.

**To test.** The spec asks for nothing beyond what it draws:
`test/e2e/data/tiles/osmtile` has the Spearfish tiles at both z11 and z12
(z12 added from the experiments' `vector-tiles/pmtiles/tiles`), so every
implementation draws `templatedPMTilesMVTLayerCustomStyles.html`. Once
decided, `templatedPMTilesMVTLayer.test.js` 'Custom pmtilesRules can render
mvt data' should also check the tiles requested at map zoom 12.

## 4. Chrome that is English in every locale

Found converting `mapml-viewer/localization` (MapML.js `2455bd3`,
MapML-OpenLayers `01b7c6c`, MapML-MapLibre `d3c8bfa`, mapml-extension
`830d0a3`).

**What happens.** Some of the viewer's chrome has no message in
mapml-extension, so every implementation hard-codes it in English, and a
French or Ukrainian map shows or announces it in English. Seen in the
French and Ukrainian viewers of `mapml-viewer/localization.html`, in all
three implementations unless noted:

| String                                   | Where                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------- |
| "Layers"                                 | the layer control's toggle (`title`, `aria-label`; Leaflet's default) |
| "Sublayers"                              | the `aria-label` of a layer's group of extents                        |
| "Close popup"                            | a feature popup's close button (Leaflet's default)                    |
| "Close"                                  | the keyboard shortcuts dialog's close button                          |
| "2 centimeters to 1000 kilometers"       | the scale bar's text and `aria-label`                                 |
| "W3C Community and Business Groups logo" | the attribution's logo `alt`                                          |
| "Interactive map"                        | MapML.js only: the map's `aria-label`                                 |

And one message is wrong: mapml-extension's French `kbdFocusMap` is
"Centrer la cartehow a" (since mapml-extension `c1914cd`), the title of a
popup's Focus Map button. The fork's `cross-port-tests` branch
(`2633764`) has "Centrer la carte"; the implementations pin Maps4HTML's.

**To decide.** The keys to add to mapml-extension (and their translations
in every `_locales`), and where the implementations get mapml-extension
from while those are not merged upstream.

**To test.** `mapml-viewer/localization`'s "No English message is left in
the chrome" only knows English that has a message; once these have keys it
catches them with no change. Its French Focus Map check then needs the
corrected `kbdFocusMap`.

## 5. A CBMTILE extent's gcrs isn't a box

Found deciding issue 1 (CONTRACT.md "Location inputs").

**What happens.** An `extent`'s gcrs corners (`viewer.extent`, and those of
layers, extents, links, features and tiles) are MapML.js
`Util._convertAndFormatPCRS`'s: `topLeft` takes the longitude of the pcrs
box's bottom-left corner and the latitude of its top-right one, and
`bottomRight` the reverse. In OSMTILE and WGS84 that is the box's
longitude/latitude rectangle. In CBMTILE (Lambert conformal conic) it is
neither the corners nor a box: a 600x400 CBMTILE map at zoom 0 centred on
60, -90 reports a top-left of about -145.3, -6.8 and a bottom-right of about 26.9,
-21.4 (its top latitude south of its bottom one), in all three
implementations.

**To decide.** Whether an extent's gcrs becomes the longitude/latitude box
covering its pcrs box, as location inputs' does (with issue 2's limit to
the earth), or stays MapML.js's. Changing it changes upstream's expected
CBMTILE gcrs values in the shared extent tests (layers/general/
extentProperty) and what Copy Extent copies in gcrs.

**To test.** CBMTILE `viewer.extent` and a layer's `extent` gcrs against
the covering box (mapml-test's layers/gcrsLocationInputs has a proj4
oracle for it).

## Order

1 (location inputs with `units="gcrs"`) and 2 (WGS84's pcrs defined as its
gcrs) are done: CONTRACT.md "Location inputs" and "WGS84 extents". 3, 4
and 5 are independent. Each fix follows the
routine in [PLAN.md](PLAN.md): contract first, then each implementation's
`cross-port-tests` branch, with the evidence D9 asks for.
