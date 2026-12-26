"""A new club card on its way through the night, from the form in the shop to a customer."""

from visuals import at, go, scene, step

SURE, ASK = 10, 6
points = {"initial fits": 1, "same phone": 4, "same street": 3}
assert ASK <= sum(points.values()) < SURE and sum(points.values()) == 8

s = scene(wide=(680, 290), narrow=(340, 460))
s.part("shop", "database", at(56, 66), at(56, 60), name="4 systems")
s.part("load", "server", at(206, 66), at(176, 60), name="Loader")
s.part("people", "block", at(404, 66, size=(190, 70), badge=(0, 50)), at(230, 186, size=(190, 64), badge=(0, 46)), name="source_people")
s.part("match", "server", at(600, 66, badge=(0, -48)), at(56, 180, badge=(8, -48)), name="Matching")
s.part("links", "block", at(540, 216, size=(190, 70), badge=(0, 50)), at(230, 292, size=(190, 64), badge=(36, 46)), name="links")
s.part("customers", "block", at(290, 216, size=(190, 70), badge=(0, 50)), at(230, 398, size=(190, 64), badge=(0, 46)), name="customers")
s.part("clock", "clock", at(56, 216, value=(0, 40)), at(290, 60, 0.9, value=(0, 40)))
s.wire("take", "shop", "load")
s.wire("add", "load", "people", points=[(240, 66), (301, 66)], narrow={"points": [(176, 118), (176, 146)]})
s.wire("read", "people", "match", points=[(507, 66), (566, 66)], narrow={"points": [(127, 186), (90, 186)]})
s.wire("link", "match", "links", points=[(600, 124), (600, 173)], narrow={"points": [(56, 238), (56, 292), (127, 292)]})
s.wire("build", "links", "customers", points=[(437, 216), (393, 216)], narrow={"points": [(182, 332), (182, 358)]})
VALUES = {"people": "to Sunday", "links": "to Sunday", "customers": "to Sunday"}


def show(say, time, values=None, **drawn):
    VALUES.update(values or {})
    step(say, s.draw(values=VALUES | {"clock": time}, **drawn))


show("Monday 14 December. In the shop in Bonn, a “V. Berg” fills in the form for **card 880**.", "Mon 17:30", now="shop")
show("At night the loader adds what is new or changed. Card 880 is one of **12,000** records.", "Tue 02:10", {"people": "to Monday"}, now=["take", "add"], badges={"people": ("880 added", "done")}, moves=[go("take", "add", tag="880", ms=2000)])
show("880 has no email, so nothing fits for certain. It has the phone and street of the Bergs: **8 points**.", "Tue 02:20", now="read", badges={"match": "8 points"}, moves=[go("read", tag="880")])
show("It would take 10 to join it. So it gets **a customer of its own**, until someone has looked.", "Tue 02:25", {"links": "to Monday"}, now="link", badges={"links": ("880 is 42", "done")}, moves=[go("link", tag="42")])
show("Last, the profiles are made again where a record or a link has changed.", "Tue 02:35", {"customers": "to Monday"}, now="build", badges={"customers": ("42 is new", "done")}, moves=[go("build", tag="42")])
