"""One comment, and the phones that have to show it."""

from visuals import at, column, scene, still

s = scene(wide=(680, 250), narrow=(340, 372))
s.part("mina", "phone", at(60, 125), at(170, 40, beside=True), name="Mina")
s.part("says", "block", at(290, 125, size=(210, 66)), at(170, 142, size=(210, 66)), name="The tail is green!")
for i, name in enumerate(["Bo", "Lin", "1M others"]):
    s.part(f"to{i}", "phone", at(530, 42 + i * 83, 0.9, beside=True), at(56 + i * 114, 286, 0.9), name=name)
    y = 42 + i * 83
    s.wire(
        f"w{i}", "says", f"to{i}", points=[(403, 113 + i * 12), (450, 113 + i * 12), (450, y), (502, y)] if i != 1 else [(403, y), (502, y)],
        narrow={"points": [(158 + i * 12, 183), (158 + i * 12, 214), (56 + i * 114, 214), (56 + i * 114, 248)] if i != 1 else [(170, 183), (170, 248)]},
    )
s.wire("writes", "mina", "says", narrow={})
still(
    "Mina writes once. A million phones should show it within 2 seconds.",
    column(s.draw(now=[f"w{i}" for i in range(3)], filled={"says": 1}, values={"says": "Comet Night"})),
)
