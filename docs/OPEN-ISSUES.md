# Open issues to resolve before merging

Problems found while converting specs that are bigger than one conversion:
they need a decision, then a fix in every implementation, then a spec. Each
must be resolved (fixed, or decided and recorded in
[CONTRACT.md](CONTRACT.md)) before the `cross-port-tests` branches are
merged. Code references are at the commits named, so they can be found again
after the code moves.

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

1 (location inputs with `units="gcrs"`), 2 (WGS84's pcrs defined as its
gcrs) and 3 (the tile a vector tile `tref`'s `{z}`, `{x}`, `{y}` name) are
done: CONTRACT.md "Location inputs", "WGS84 extents" and "Vector tile
zooms". 4 and 5 are independent. Each fix follows the
routine in [PLAN.md](PLAN.md): contract first, then each implementation's
`cross-port-tests` branch, with the evidence D9 asks for.
