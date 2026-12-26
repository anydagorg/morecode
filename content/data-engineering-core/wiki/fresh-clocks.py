"""Two ages of the table of deliveries, by the time of loading and by the time of the event."""

from visuals import at, column, scene, still

LOOK, LOADED, LAST = 7 * 60, 2 * 60 + 10, 19 * 60 + 40  # minutes of the day
DAY = 24 * 60


def age(minutes):
    return f"{minutes // 60} h {minutes % 60:02}"


today, before = LOOK - LOADED, LOOK - LOADED + DAY
evening, older = LOOK + DAY - LAST, LOOK + 2 * DAY - LAST
assert [age(n) for n in (today, before, evening, older)] == ["4 h 50", "28 h 50", "11 h 20", "35 h 20"]
LIMITS = 8 * 60, 14 * 60
assert DAY + LOADED - LAST + DAY > 30 * 60  # the newest parcel just before the next load, for a check at any hour
MORNINGS = [
    ("usual", "As usual", "a new file came", today, evening),
    ("none", "No file", "nothing was loaded", before, older),
    ("again", "The wrong file", "yesterday's came again", today, older),
]
assert [(load <= LIMITS[0], event <= LIMITS[1]) for *_, load, event in MORNINGS] == [(True, True), (False, False), (True, False)]

s = scene(wide=(680, 252), narrow=(340, 330))
s.part("h1", "none", at(330, 12), at(86, 12), name="Last load")
s.part("h2", "none", at(560, 12), at(254, 12), name="Newest delivery")
badges = {}
for i, (id, name, note, load, event) in enumerate(MORNINGS):
    y, slim = 66 + i * 74, 46 + i * 100
    s.part(id, "none", at(100, y - 9), at(170, slim), name=name, note=note)
    for kind, minutes, limit, wide, narrow in (("l", load, LIMITS[0], 330, 86), ("e", event, LIMITS[1], 560, 254)):
        s.part(f"{id}{kind}", "block", at(wide, y, size=(200, 54), badge=(0, 13)), at(narrow, slim + 52, size=(156, 50), badge=(0, 12)), name=age(minutes))
        badges[f"{id}{kind}"] = ("fresh", "done") if minutes <= limit else ("old", "bad")

still(
    "At 07:00 on three mornings: hours since the last load (limit 8) and since the last parcel arrived (limit 14).",
    column(s.draw(badges=badges)),
)
