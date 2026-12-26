"""The whole design: two jobs, two stores, two readers, and a check of what was served."""

from visuals import at, column, scene, still

s = scene(wide=(690, 350), narrow=(340, 474))
s.part("sales", "database", at(48, 60), at(44, 46), name="orders")
s.part("night", "server", at(180, 60), at(146, 46), name="Nightly job")
s.part("values", "block", at(386, 60, size=(190, 70)), at(240, 168, size=(180, 58)), name="feature_values")
s.part("train", "file", at(610, 60), at(292, 46), name="Training")
s.part("clicks", "queue", at(48, 200), at(50, 168), name="clicks")
s.part("stream", "server", at(180, 200), at(50, 296), name="Stream job")
s.part("now", "block", at(386, 200, size=(190, 70)), at(240, 296, size=(180, 58)), name="features_now")
s.part("shop", "browser", at(610, 196), at(240, 404), name="Basket page")
s.part("check", "shield", at(386, 296, beside=True), at(66, 404), name="Nightly check")
s.wire("a", "sales", "night")
s.wire("b", "night", "values", points=[(214, 54), (283, 54)], narrow={"points": [(180, 46), (212, 46), (212, 131)]})
s.wire("c", "values", "train", points=[(489, 60), (582, 60)], narrow={"points": [(292, 131), (292, 108)]})
s.wire("d", "clicks", "stream", narrow={"points": [(50, 234), (50, 256)]})
s.wire("e", "stream", "now", points=[(214, 206), (283, 206)], narrow={"points": [(84, 304), (142, 304)]})
s.wire("f", "stream", "values", points=[(214, 190), (252, 190), (252, 74), (283, 74)], narrow={"points": [(84, 286), (114, 286), (114, 168), (142, 168)]})
s.wire("g", "values", "now", points=[(386, 103), (386, 157)], narrow={"points": [(240, 205), (240, 259)]})
s.wire("h", "now", "shop", points=[(489, 196), (568, 196)], narrow={"points": [(240, 333), (240, 370)]})
s.wire("i", "shop", "check", points=[(610, 254), (610, 296), (530, 296)], narrow={"points": [(198, 404), (98, 404)]})
still(
    "Both jobs write to both stores. What the page has read is compared each night with the offline store.",
    column(s.draw(now=["b", "e", "f", "g"], filled={"values": 1, "now": 1}, values={"values": "all, with times", "now": "the newest"})),
)
