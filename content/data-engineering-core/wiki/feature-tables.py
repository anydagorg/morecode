"""One definition fills two stores: one that keeps every value, and one that keeps the newest."""

from visuals import at, column, scene, still

s = scene(wide=(690, 250), narrow=(340, 430))
s.part("rules", "block", at(108, 125, size=(180, 76)), at(170, 46, size=(230, 66)), name="definitions")
s.part("values", "block", at(350, 60, size=(200, 76)), at(88, 182, size=(160, 72)), name="feature_values")
s.part("now", "block", at(350, 190, size=(200, 76)), at(256, 182, size=(160, 72)), name="features_now")
s.part("rows", "block", at(588, 60, size=(180, 76)), at(88, 310, size=(160, 72)), name="training_rows")
s.part("shop", "browser", at(588, 182), at(256, 304), name="Basket page")
s.wire("a", "rules", "values", points=[(202, 108), (226, 108), (226, 60), (246, 60)], narrow={"points": [(88, 83), (88, 142)]})
s.wire("b", "rules", "now", points=[(202, 142), (226, 142), (226, 190), (246, 190)], narrow={"points": [(256, 83), (256, 142)]})
s.wire("c", "values", "rows", points=[(454, 60), (494, 60)], narrow={"points": [(88, 222), (88, 270)]})
s.wire("d", "now", "shop", points=[(454, 184), (546, 184)], narrow={"points": [(256, 222), (256, 268)]})
still(
    "One definition for each feature. The offline store keeps every value, and the online store only the newest.",
    column(s.draw(filled={"rules": 1}, now=["a", "b"], values={"rules": "one for both", "values": "offline: all", "now": "online: newest", "rows": "row = a basket"})),
)
