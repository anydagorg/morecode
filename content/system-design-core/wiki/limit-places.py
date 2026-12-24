"""Three places for the limiter: in each server, as its own service, or in the gateway."""

from visuals import at, column, scene, still

ROWS = (30, 138, 246)


def place(title, note, parts, wires, badge=None, **marks):
    s = scene(wide=(210, 304))
    s.part("app", "phone", at(105, ROWS[0], 0.8), name="Surf app")
    for id, icon, x, row, name in parts:
        s.part(id, icon, at(x, ROWS[row], 0.8, badge=(62, 0)), name=name)
    for id, a, b in wires:
        s.wire(id, a, b, leave="bottom", enter="top", shift={"a": -8, "b": 8}.get(b, 0) if len(wires) == 4 and a == "app" else 0)
    return column(s.draw(badges=badge, **marks), title=title, note=note)


still(
    "Three places for the limiter. Each one can use a shared count.",
    place(
        "In each server", "Can see everything about a call, but every team has to build it in.",
        [("a", "server", 48, 1, "Server A"), ("b", "server", 162, 1, "Server B"), ("la", "shield", 48, 2, "Limiter"), ("lb", "shield", 162, 2, "Limiter")],
        [("w1", "app", "a"), ("w2", "app", "b"), ("w3", "a", "la"), ("w4", "b", "lb")],
    ),
    place(
        "A service of its own", "Any server can ask it. The cost is one more trip for each request.",
        [("a", "server", 105, 1, "Server"), ("l", "shield", 105, 2, "Limiter service")],
        [("w1", "app", "a"), ("w2", "a", "l")],
    ),
    place(
        "In the gateway", "A refused request never reaches a server. It only knows what the request says.",
        [("l", "shield", 105, 1, "Gateway"), ("a", "server", 105, 2, "Server")],
        [("w1", "app", "l"), ("w2", "l", "a")],
        badge={"l": ("here", "done")}, now=["l", "w1"],
    ),
)
