"""One case, written once, goes to a runner for each language, and one checker compares."""

from visuals import at, column, scene, still


def trips(boxes, limit):
    """How many trips the ferry makes when the boxes go on in order."""
    count, load = 0, limit
    for box in boxes:
        if load + box > limit:
            count, load = count + 1, 0
        load += box
    return count


def slip(boxes, limit):
    """The same with a mistake: a full ferry is counted once more at the end."""
    return trips(boxes, limit) + 1


CASE = ([40, 30, 60, 20], 100)
expected = trips(*CASE)
assert (expected, slip(*CASE)) == (2, 3)

s = scene(wide=(680, 270), narrow=(340, 474))
s.part("case", "file", at(76, 134), at(170, 36), name="Case 1, as JSON", note="[40,30,60,20], 100")
for i, (name, answer) in enumerate([("Python", expected), ("Java", expected), ("C++", slip(*CASE))]):
    s.part(f"r{i}", "block", at(330, 46 + i * 88, size=(170, 64)), at(60 + i * 110, 208, size=(100, 64)), name=name)
s.part("check", "shield", at(590, 134), at(170, 380), name="Checker", note="expects 2")
for i in range(3):
    y, off, x = 46 + i * 88, 134 + (i - 1) * 16, 60 + i * 110
    small = 170 + (i - 1) * 16
    s.wire(f"a{i}", "case", f"r{i}", points=[(106, y), (237, y)] if i == 1 else [(106, off), (190, off), (190, y), (237, y)],
           narrow={"points": [(170, 114), (170, 168)] if i == 1 else [(small, 114), (small, 138), (x, 138), (x, 168)]})
    s.wire(f"b{i}", f"r{i}", "check", points=[(423, y), (558, y)] if i == 1 else [(423, y), (490, y), (490, off), (558, off)],
           narrow={"points": [(170, 248), (170, 341)] if i == 1 else [(x, 248), (x, 296), (small, 296), (small, 341)]})
still(
    "The same case for three people's programs. The C++ one is wrong: it answers 3.",
    column(s.draw(bad="b2", values={"r0": "answers 2", "r1": "answers 2", "r2": ("answers 3", "bad")})),
)
