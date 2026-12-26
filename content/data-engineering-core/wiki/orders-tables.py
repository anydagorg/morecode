"""The three tables: every change as it came, and the two tables that are made from them."""

from visuals import at, column, scene, still

s = scene(wide=(680, 236), narrow=(340, 330))
s.part("changes", "block", at(150, 118, size=(230, 76), badge=(0, -58)), at(170, 60, size=(230, 70), badge=(0, -50)), name="order_changes")
s.part("now", "block", at(536, 56, size=(230, 70), badge=(0, 0)), at(86, 256, size=(156, 70)), name="orders_now")
s.part("versions", "block", at(536, 180, size=(230, 70)), at(254, 256, size=(156, 70)), name="order_versions")
s.wire("last", "changes", "now", label="the last change", points=[(267, 100), (340, 100), (340, 56), (419, 56)], label_at=(286, 40), narrow={"points": [(86, 97), (86, 219)], "label_at": (96, 142)})
s.wire("each", "changes", "versions", label="each, with its end", points=[(267, 136), (340, 136), (340, 180), (419, 180)], label_at=(270, 208), narrow={"points": [(254, 97), (254, 219)], "label_at": (106, 188)})
still(
    "`order_changes` is only ever added to. The two others can be thrown away and made from it again.",
    column(s.draw(filled={"changes": 1}, values={"changes": "row = a change", "now": "row = an order", "versions": "row = a state"})),
)
