"""One row of the product dimension: a key for the joins, the shop's code, and words for the questions."""

from visuals import at, column, scene, still

CELLS = [("product_key", "71"), ("code", "1007"), ("name", "Fountain pen"), ("category", "Pens"), ("brand", "Fern"), ("colour", "blue")]
s = scene(wide=(680, 232), narrow=(340, 340))
SIZES = [104, 104, 116, 104, 104, 104]
PLACES = [58, 168, 284, 400, 510, 620]
for i, (name, _) in enumerate(CELLS):
    s.part(name, "block", at(PLACES[i], 36, size=(SIZES[i], 56)), at(88 + i % 2 * 164, 124 + i // 2 * 60, size=(160, 56)), name=name)
s.part("sales", "table", at(58, 154), at(52, 34, beside=True), name="sales", note="joins on it")
s.part("shop", "database", at(168, 154), at(210, 34, beside=True), name="the shop", note="its own code")
s.part("people", "person", at(452, 154), at(80, 304, 0.8, beside=True), name="questions", note="filter, group by")
s.wire("w1", "sales", "product_key", points=[(58, 122), (58, 70)], narrow={"points": [(52, 64), (52, 92)]})
s.wire("w2", "shop", "code", points=[(168, 115), (168, 70)], narrow={"points": [(210, 71), (210, 92)]})
WORDS = [name for name, _ in CELLS[2:]]
for i, name in enumerate(WORDS):
    x = PLACES[i + 2]
    turn, lane = [(440, 106), (447, 94), (457, 94), (464, 106)][i]
    s.wire(f"q{i}", "people", name, points=[(turn, 116), (turn, lane), (x, lane), (x, 70)], narrow=False)
still(
    "One row describes one product. The full boxes are what people ask by.",
    column(s.draw(values=dict(CELLS), filled=dict.fromkeys(WORDS, 1))),
)
