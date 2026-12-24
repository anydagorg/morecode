"""Two answers on two days, and the one moment when both people hear about it."""

from visuals import at, column, scene, still

s = scene(wide=(680, 132), narrow=(340, 236))
s.part("maya", "phone", (56, 50), (56, 44), name="Maya")
s.part("jonas", "phone", (624, 50), (284, 44), name="Jonas")
s.part("match", "block", at(340, 50, size=(170, 64)), at(170, 196, size=(150, 64)), name="It's a match")
s.wire(
    "second", "maya", "match", label="yes, Sunday", label_at=(118, 40),
    narrow={"points": [(56, 104), (56, 196), (87, 196)], "label_at": (68, 146)},
)
s.wire(
    "first", "jonas", "match", label="yes, Tuesday", label_at=(474, 40),
    narrow={"points": [(284, 104), (284, 196), (253, 196)], "label_at": (176, 146)},
)
still(
    "Jonas says yes on Tuesday, Maya on Sunday. Only then do both hear about it.",
    column(s.draw(now=["first", "second"], filled={"match": 1}, values={"match": "Sunday, 20:14"})),
)
