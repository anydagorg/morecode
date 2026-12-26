"""The A5 pad moves to another category: two rows for one pad, and each sale keeps the row of its day."""

from datetime import date

from visuals import at, column, scene, still

MOVED = date(2026, 12, 1)
OLD, NEW = 140, 5002  # the pad's two keys; Lune's red ink took 5001
SALES = [("1042", date(2026, 11, 2)), ("6102", date(2026, 12, 1))]
keys = [OLD if day < MOVED else NEW for _, day in SALES]
assert keys == [140, 5002]

s = scene(wide=(680, 196), narrow=(340, 310))
s.part("before", "block", at(130, 52, size=(210, 60)), at(84, 64, size=(156, 60)), name="order 1042, 2 Nov")
s.part("after", "block", at(130, 142, size=(210, 60)), at(256, 64, size=(156, 60)), name="order 6102, 1 Dec")
s.part("old", "block", at(540, 52, size=(230, 60)), at(84, 230, size=(156, 60)), name="until 1 Dec 26")
s.part("new", "block", at(540, 142, size=(230, 60)), at(256, 230, size=(156, 60)), name="from 1 Dec 26")
s.wire("a", "before", "old", label="key 140", narrow={"points": [(84, 98), (84, 196)], "label_at": (92, 152)})
s.wire("b", "after", "new", label="key 5002", narrow={"points": [(256, 98), (256, 196)], "label_at": (264, 152)})
still(
    "The A5 pad moved from Paper to Drawing on 1 December 2026. It has two rows, and each sale points to one.",
    column(s.draw(values={"before": "4 pads, €12", "after": "1 pad, €3", "old": "A5 pad, Paper", "new": "A5 pad, Drawing"}, filled={"old": 1, "new": 1})),
)
