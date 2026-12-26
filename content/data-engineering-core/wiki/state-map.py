"""What a stream job holds in memory between events: counts, events that wait, and a copy of a table."""

from visuals import at, column, scene, still

s = scene(wide=(680, 340), narrow=(340, 464))
HELD = [("count", "counts", "views a customer"), ("wait", "waiting events", "a view, a basket"), ("copy", "a copy of a table", "customers")]
s.part("events", "queue", at(70, 150), at(170, 46), name="events")
s.part("job", "server", at(240, 150), at(170, 164, 0.9, beside=True), name="Stream job")
s.part("out", "browser", at(240, 286, 0.9, beside=True), at(170, 418, 0.9, beside=True), name="Results")
for i, (id, name, what) in enumerate(HELD):
    s.part(id, "block", at(520, 66 + i * 90, size=(210, 62)), at(170, 228 + i * 62, size=(200, 52)), name=name)
s.wire("in", "events", "job", points=[(116, 150), (206, 150)], narrow={"points": [(170, 110), (170, 128)]})
s.wire("answer", "job", "out", points=[(240, 210), (240, 254)], narrow={"points": [(132, 164), (50, 164), (50, 418), (134, 418)]})
s.wire("keep0", "job", "count", points=[(274, 138), (356, 138), (356, 66), (411, 66)], plain=True, narrow=False)
s.wire("keep1", "job", "wait", points=[(274, 156), (411, 156)], plain=True, narrow=False)
s.wire("keep2", "job", "copy", points=[(274, 174), (356, 174), (356, 246), (411, 246)], plain=True, narrow=False)

still(
    "A job answers from the event in its hand and from what it has **kept**, which is its state.",
    column(s.draw(values={id: what for id, _, what in HELD}, filled={id: 1 for id, *_ in HELD})),
)
