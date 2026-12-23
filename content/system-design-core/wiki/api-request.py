"""One request taken apart: its verb, its resource, an id and a nested resource."""

from visuals import at, column, scene, still

PIECES = [
    ("GET", "verb", "person", "reads only"),
    ("/events", "resource", "table", "all events"),
    ("/123", "id", "file", "event 123"),
    ("/tickets", "nested resource", "queue", "its tickets"),
]
assert "".join(piece for piece, *_ in PIECES) == "GET/events/123/tickets"

s = scene(wide=(680, 190), narrow=(340, 330))
for i, (piece, role, icon, means) in enumerate(PIECES):
    x, y = 85 + i * 170, 42 + i * 82
    s.part(f"piece{i}", "none", at(x, 26), at(72, y - 6), name=piece, note=role, big=True)
    s.part(f"thing{i}", icon, at(x, 120, 0.9), at(214, y, 0.74, beside=True), name=means)
    s.wire(
        f"is{i}", f"piece{i}", f"thing{i}", plain=True,
        points=[(x, 54), (x, 80)], narrow={"points": [(140, y), (180, y)]},
    )
still(
    "`GET /events/123/tickets` asks for the tickets of event 123.",
    column(s.draw(now=[f"is{i}" for i in range(len(PIECES))])),
)
