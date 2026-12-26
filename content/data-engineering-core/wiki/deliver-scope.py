"""What "exactly once" covers: from Kafka to Kafka, into a store that takes part, and not beyond."""

from visuals import at, column, scene, still

s = scene(wide=(680, 350), narrow=(340, 470))
ROWS = [
    ("queue", "another topic", "one transaction", ("once", "done")),
    ("database", "a database", "offset or key", ("once", "done")),
    ("phone", "an email", "sent, then crash", ("can repeat", "bad")),
]
for i, (icon, what, how, _) in enumerate(ROWS):
    y, slim = 66 + i * 108, 62 + i * 148
    s.part(f"in{i}", "queue", at(70, y), at(60, slim), name="orders")
    s.part(f"job{i}", "server", at(286, y, 0.9, badge=(0, -44)), at(170, slim, 0.9, badge=(0, -44)), name="reader")
    s.part(f"out{i}", icon, at(506, y, 0.9, badge=(108, 0)), at(284, slim, 0.9, badge=(-6, 66)), name=what)
    s.wire(f"a{i}", f"in{i}", f"job{i}", points=[(116, y), (254, y)], narrow={"points": [(104, slim), (138, slim)]})
    s.wire(f"b{i}", f"job{i}", f"out{i}", label=how, points=[(318, y), (466, y)], narrow={"points": [(202, slim), (248, slim)], "label_at": (92, slim + 64)})

still(
    "Kafka can do it between its own topics. Elsewhere the other side has to take part.",
    column(s.draw(badges={f"out{i}": verdict for i, (*_, verdict) in enumerate(ROWS)}, bad=["b2"])),
)
