"""Expand, migrate, contract: `total` becomes `goods_total`, and every reader always finds its column."""

from visuals import at, go, scene, step

OLD, NEW = "total", "goods_total"
READERS = {"page": "order page", "model": "daily_revenue"}

s = scene(wide=(680, 290), narrow=(340, 400))
s.part("app", "server", at(70, 140, value=(0, 74)), at(170, 46, value=(0, 72)), name="App writes")
s.part("old", "block", at(330, 70, size=(170, 66)), at(82, 184, size=(130, 66)), name=OLD)
s.part("new", "block", at(330, 210, size=(170, 66)), at(258, 184, size=(130, 66)), name=NEW)
s.part("page", "block", at(590, 70, size=(160, 66)), at(82, 340, size=(136, 66)), name=READERS["page"])
s.part("model", "block", at(590, 210, size=(160, 66)), at(258, 340, size=(136, 66)), name=READERS["model"])
s.wire("w_old", "app", "old", points=[(108, 126), (176, 126), (176, 70), (243, 70)], narrow={"points": [(132, 46), (82, 46), (82, 149)]})
s.wire("w_new", "app", "new", points=[(108, 154), (176, 154), (176, 210), (243, 210)], narrow={"points": [(208, 46), (258, 46), (258, 149)]})
s.wire("old_page", "old", "page", points=[(417, 56), (508, 56)], narrow={"points": [(54, 219), (54, 305)]})
s.wire("new_page", "new", "page", points=[(417, 196), (460, 196), (460, 90), (508, 90)], narrow={"points": [(216, 219), (216, 258), (112, 258), (112, 305)]})
s.wire("old_model", "old", "model", points=[(417, 84), (486, 84), (486, 190), (508, 190)], narrow={"points": [(124, 219), (124, 280), (228, 280), (228, 305)]})
s.wire("new_model", "new", "model", points=[(417, 230), (508, 230)], narrow={"points": [(288, 219), (288, 305)]})
WIRES = ["w_old", "w_new", "old_page", "new_page", "old_model", "new_model"]


def show(say, writes, columns, reads, **drawn):
    """`writes` and `columns` are the columns written and there, `reads` the one each reader takes."""
    assert set(writes) <= set(columns)
    for reader, column in reads.items():
        assert column in writes, f"{reader} reads {column}, which nobody writes"
    on = ["w_old"] * (OLD in writes) + ["w_new"] * (NEW in writes)
    on += [f"{'old' if column == OLD else 'new'}_{reader}" for reader, column in reads.items()]
    says = {OLD: ("old", OLD), NEW: ("new", NEW)}
    values = {"app": "both" if len(writes) == 2 else writes[0]}
    for column, (part, _) in says.items():
        values[part] = "written" if column in writes else "not written" if column in columns else "not there"
    values |= {reader: f"← {column}" for reader, column in reads.items()}
    hidden = [wire for wire in WIRES if wire not in on]
    filled = {says[column][0]: 1 for column in writes}
    step(say, s.draw(values=values, hidden=hidden, filled=filled, **drawn))


BOTH = [OLD, NEW]
show("The app writes `total`. The order page and `daily_revenue` read it.", [OLD], [OLD], {"page": OLD, "model": OLD}, moves=[go("w_old", tag="€25")])
show("**Expand**: add `goods_total` beside it. The app writes **both**, and old rows are filled in.", BOTH, BOTH, {"page": OLD, "model": OLD}, now=["new", "w_new"], moves=[go("w_old", tag="€25"), go("w_new", tag="€25")])
show("**Migrate**: move one reader at a time. The order page reads `goods_total` now.", BOTH, BOTH, {"page": NEW, "model": OLD}, now=["page", "new_page"])
show("Then `daily_revenue`. Both columns are still written, so either move can be undone.", BOTH, BOTH, {"page": NEW, "model": NEW}, now=["model", "new_model"])
show("No reader takes `total` any more. The app stops writing it.", [NEW], BOTH, {"page": NEW, "model": NEW}, now="old")
show("**Contract**: drop `total`. At no step did a reader ask for a column that wasn't written.", [NEW], [NEW], {"page": NEW, "model": NEW}, done=["new", "page", "model"])
