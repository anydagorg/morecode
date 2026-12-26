"""Type 1: the new category is written over the old, and November's report changes with it."""

from datetime import date

from visuals import at, go, scene, step

SALES = [("1042", date(2026, 11, 2), 12), ("6101", date(2026, 11, 30), 6)]  # the pad's sales in November
TOTAL = sum(money for *_, money in SALES)
assert TOTAL == 18


def november(category):
    """What a report by category says of November, with one row for the pad."""
    return {name: TOTAL if name == category else 0 for name in ("Paper", "Drawing")}


assert november("Paper") == {"Paper": 18, "Drawing": 0} and november("Drawing") == {"Paper": 0, "Drawing": 18}

s = scene(wide=(680, 250), narrow=(340, 402))
s.part("shop", "server", at(52, 62, badge=(8, -50)), at(170, 40, 0.9, beside=True, badge=(-26, -24)), name="Shop")
s.part("row", "block", at(280, 62, size=(170, 60), badge=(0, -48)), at(170, 126, size=(180, 60), badge=(70, -44)), name="product 140")
s.part("s1", "block", at(178, 196, size=(166, 60)), at(84, 242, size=(156, 60)), name="order 1042, 2 Nov")
s.part("s2", "block", at(382, 196, size=(166, 60)), at(256, 242, size=(156, 60)), name="order 6101, 30 Nov")
s.part("paper", "block", at(590, 62, size=(160, 60), badge=(0, -44)), at(84, 364, size=(156, 60), badge=(0, -44)), name="pad in Paper, Nov")
s.part("drawing", "block", at(590, 152, size=(160, 60)), at(256, 364, size=(156, 60)), name="pad in Drawing, Nov")
s.wire("move", "shop", "row", points=[(86, 62), (187, 62)], narrow={"points": [(170, 74), (170, 88)]})
s.wire("p1", "s1", "row", points=[(178, 158), (178, 128), (250, 128), (250, 100)], narrow={"points": [(84, 204), (84, 184), (140, 184), (140, 164)]})
s.wire("p2", "s2", "row", points=[(382, 158), (382, 128), (310, 128), (310, 100)], narrow={"points": [(256, 204), (256, 184), (200, 184), (200, 164)]})


def show(say, category, on=(), **drawn):
    report = november(category)
    values = {"row": category, "s1": "4 pads, €12", "s2": "2 pads, €6", "paper": f"€{report['Paper']}", "drawing": f"€{report['Drawing']}"}
    hidden = [wire for wire in ("move",) if wire not in on]
    step(say, s.draw(values=values, now=list(on), hidden=hidden, **drawn))


show("The A5 pad is in **Paper**. Its two November sales, €18, count for Paper.", "Paper", filled={"paper": 1})
show("On 1 December the shop moves it to Drawing. **Type 1** writes over the old word.", "Drawing", ["move"], badges={"row": "changed"}, filled={"row": 1}, moves=[go("move", tag="Drawing", ms=1400)])
show("Ask about November again: the pad's **€18** has left Paper and counts for Drawing.", "Drawing", filled={"drawing": 1}, badges={"paper": ("was €18", "bad")})
show("No sale changed. Both still point to row 140, which no longer knows **Paper**.", "Drawing", ["p1", "p2"], badges={"row": ("no Paper", "bad")})
