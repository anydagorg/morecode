"""Iris's order of Monday on its way into a feature, and to the page that reads it on Tuesday."""

from visuals import at, go, scene, step

BEFORE = 2  # orders of the last 90 days, without Monday's
AFTER = BEFORE + 1

s = scene(wide=(690, 290), narrow=(340, 460))
s.part("sales", "database", at(48, 66, badge=(0, -48)), at(48, 60, badge=(6, -46)), name="orders")
s.part("job", "server", at(178, 66), at(170, 60), name="Nightly job")
s.part("values", "block", at(364, 66, size=(180, 70), badge=(0, 50)), at(230, 184, size=(190, 64), badge=(-50, 46)), name="feature_values")
s.part("now", "block", at(592, 66, size=(176, 70), badge=(0, -48)), at(230, 290, size=(190, 64), badge=(-50, 46)), name="features_now")
s.part("page", "browser", at(592, 216, badge=(-70, -38)), at(56, 284, badge=(0, -44)), name="Basket page")
s.part("served", "block", at(364, 216, size=(180, 70), badge=(0, 50)), at(230, 398, size=(190, 64)), name="served")
s.part("clock", "clock", at(110, 216, value=(0, 40)), at(290, 60, 0.9, value=(0, 40)))
s.wire("read", "sales", "job")
s.wire("write", "job", "values", points=[(212, 66), (266, 66)], narrow={"points": [(170, 118), (170, 144)]})
s.wire("copy", "values", "now", points=[(458, 66), (496, 66)], narrow={"points": [(260, 224), (260, 250)]})
s.wire("ask", "now", "page", points=[(592, 105), (592, 180)], narrow={"points": [(131, 284), (98, 284)]})
s.wire("log", "page", "served", points=[(550, 216), (462, 216)], narrow={"points": [(56, 344), (56, 398), (127, 398)]})
VALUES = {"values": "to Sunday", "now": f"Iris: {BEFORE} orders", "served": "to Monday"}


def show(say, time, values=None, **drawn):
    VALUES.update(values or {})
    step(say, s.draw(values=VALUES | {"clock": time}, **drawn))


show("Monday 7 December. Iris buys two inks, **order 9301**. No feature knows of it yet.", "Mon 20:15", now="sales", badges={"sales": "9301"})
show("At night the job counts each customer's orders of the last 90 days. **Iris has 3**.", "Tue 02:20", {"values": "to Monday"}, now=["read", "write"], badges={"values": ("Iris: 3", "done")}, moves=[go("read", "write", tag="9301", ms=2000)])
show("The newest values go online. The shop can read them **from 02:30**, and that time is noted offline.", "Tue 02:30", {"now": f"Iris: {AFTER} orders"}, now="copy", badges={"values": ("from 02:30", "done")}, moves=[go("copy", tag="3")])
show("Iris opens her basket. The page reads all 20 features **with one question**, in 5 ms.", "Tue 14:20", now="ask", badges={"page": "5 ms"}, moves=[go("ask", tag="3, and 19 more")])
show("What it has read is **written down** with the time. At night this is compared.", "Tue 14:20", {"served": "3, at 14:20"}, now="log", moves=[go("log", tag="3")])
