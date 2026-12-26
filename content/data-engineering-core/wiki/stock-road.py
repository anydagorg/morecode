"""60 pads go from Berlin to Lisbon, and are in one place at every moment, the road too."""

from visuals import at, go, scene, step

BOX = 60
MOVES = [("Berlin", -BOX), ("the road", BOX), ("the road", -BOX), ("Lisbon", BOX)]
assert sum(pieces for _, pieces in MOVES) == 0

s = scene(wide=(680, 176), narrow=(340, 330))
for i, (id, name) in enumerate([("berlin", "Berlin"), ("road", "On the road"), ("lisbon", "Lisbon")]):
    s.part(id, "block", at(104 + i * 236, 76, size=(170, 72), badge=(0, 56)), at(112, 44 + i * 112, size=(190, 66), badge=(158, 0)), name=name)
s.wire("leave", "berlin", "road")
s.wire("arrive", "road", "lisbon")


def show(say, berlin, road, lisbon, **drawn):
    held = {"berlin": berlin, "road": road, "lisbon": lisbon}
    assert sum(held.values()) == BOX
    step(say, s.draw(values={id: f"{n} of the 60" for id, n in held.items()}, filled={id: 1 for id, n in held.items() if n}, **drawn))


show("Tuesday. Lisbon is running low, so Berlin packs **60 pads** for it: transfer T-212.", BOX, 0, 0)
show(
    "Wednesday, they leave. That is **two movements**: 60 out of Berlin, and 60 onto the road.",
    0, BOX, 0, now="leave", badges={"berlin": "−60", "road": "+60"}, moves=[go("leave", tag="T-212")],
)
show("Thursday and Friday they are in no building. **Without the road**, 60 pads would be missing.", 0, BOX, 0, now="road")
show(
    "Saturday, they arrive. **Two more movements**: 60 off the road, and 60 into Lisbon.",
    0, 0, BOX, now="arrive", badges={"road": "−60", "lisbon": "+60"}, moves=[go("arrive", tag="T-212")],
)
show("The four movements add up to **zero**. A transfer changes where the pads are, and never how many.", 0, 0, BOX, badges={"lisbon": ("60 arrived", "done")})
