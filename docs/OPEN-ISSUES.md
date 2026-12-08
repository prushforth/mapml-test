# Open issues to resolve before merging

Problems found while converting specs that are bigger than one conversion:
they need a decision, then a fix in every implementation, then a spec. Each
must be resolved (fixed, or decided and recorded in
[CONTRACT.md](CONTRACT.md)) before the `cross-port-tests` branches are
merged. Code references are at the commits named, so they can be found again
after the code moves.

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
