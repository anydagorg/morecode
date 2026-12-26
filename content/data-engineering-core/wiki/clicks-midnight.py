"""Three sessions around midnight, and what the run of 02:00 makes of each."""

from visuals import at, column, scene, still

START, END, MIDNIGHT, RUN = 23 * 60, 26 * 60 + 15, 24 * 60, 26 * 60
WHO = [("Nina", 23 * 60 + 41, 24 * 60 + 17, "Thursday"), ("Raul", 23 * 60 + 25, RUN, "open"), ("Sara", 24 * 60 + 40, 25 * 60 + 20, "Friday")]
assert [first < MIDNIGHT for _, first, *_ in WHO] == [True, True, False]


def wide(minute):
    return 100 + (minute - START) * 560 / (END - START)


def slim(minute):
    return 12 + (minute - START) * 312 / (END - START)


s = scene(wide=(680, 230), narrow=(340, 300))
s.part("t0", "none", (wide(MIDNIGHT), 14), (slim(MIDNIGHT), 14), name="midnight")
s.part("t1", "none", (wide(RUN) - 4, 14), (slim(RUN) - 18, 14), name="02:00, the run")
for i, (name, first, last, whose) in enumerate(WHO):
    y, low = 66 + i * 58, 74 + i * 80
    s.part(f"n{i}", "none", (66, y - 8), (slim(MIDNIGHT) + 82, low - 33), name=f"{name}: {whose}")
    s.part(f"s{i}", "block", at((wide(first) + wide(last)) / 2, y, size=(wide(last) - wide(first) - (3 if last == RUN else 0), 34)), at((slim(first) + slim(last)) / 2, low, size=(slim(last) - slim(first) - (3 if last == RUN else 0), 34)))
THROUGH = ["s0", "s1", "s2"]
for id, minute in (("midnight", MIDNIGHT), ("run", RUN)):
    s.wire(id, "s0", "s2", plain=True, through=THROUGH, points=[(wide(minute), 34), (wide(minute), 218)], narrow={"points": [(slim(minute), 34), (slim(minute), 268)]})
still(
    "Nina's visit counts on Thursday, where it began. Raul's isn't over at 02:00: Thursday's too, but still open.",
    column(s.draw(filled={"s0": 1, "s1": 1}, open="s1", now=["midnight", "run"], badges={})),
)
