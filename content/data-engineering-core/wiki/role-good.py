"""One pipeline on two nights: each of the four things asked of it, met and missed."""

from visuals import at, column, scene, still

SALES, EACH = 100_000, 10  # sales a day, and € a sale on average
assert SALES * EACH == 1_000_000 and 2 * SALES == 200_000

s = scene(wide=(680, 326), narrow=(340, 480))
ASKED = [
    ("right", "Right", "Monday's total", ("€1.0M", "as the shop has"), ("€0.9M", "a file missed")),
    ("time", "On time", "needed by 08:00", ("02:40", "ready"), ("09:15", "too late")),
    ("again", "Repeatable", "sales after a rerun", ("100,000", "unchanged"), ("200,000", "all twice")),
    ("cost", "Affordable", "one night's compute", ("€2", "as planned"), ("€40", "read all again")),
]
s.part("good", "none", at(324, 12), at(85, 12), name="A good night")
s.part("bad", "none", at(554, 12), at(255, 12), name="A bad night")
for i, (id, name, note, good, bad) in enumerate(ASKED):
    y, slim = 70 + i * 74, 46 + i * 111
    s.part(id, "none", at(94, y - 10), at(170, slim), name=name, note=note)
    s.part(f"{id}g", "block", at(324, y, size=(216, 62), badge=(92, -30)), at(85, slim + 58, size=(162, 56), badge=(58, 28)), name=good[0])
    s.part(f"{id}b", "block", at(554, y, size=(216, 62), badge=(92, -30)), at(255, slim + 58, size=(162, 56), badge=(58, 28)), name=bad[0])

values = {f"{id}g": good[1] for id, _, _, good, _ in ASKED} | {f"{id}b": bad[1] for id, _, _, _, bad in ASKED}
still(
    "Four things are asked of a pipeline, on every run. One night at Quillby that meets them, and one that misses each.",
    column(s.draw(badges={f"{id}b": ("no", "bad") for id, *_ in ASKED} | {f"{id}g": ("yes", "done") for id, *_ in ASKED}, values=values)),
)
