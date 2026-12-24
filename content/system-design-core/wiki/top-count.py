"""Views go into a log, and each video has one counter that gets all of its views."""

from visuals import at, column, scene, still

COUNTERS = [("Counter 1", "Penguin race"), ("Counter 2", "Snow maze"), ("Counter 20", "Jam recipe")]
s = scene(wide=(680, 220), narrow=(340, 330))
s.part("views", "phone", (70, 110), (70, 44), name="Views", note="100,000 a second")
s.part("log", "queue", (270, 110), (264, 44), name="Log", note="split by video")
for i, (name, _) in enumerate(COUNTERS):
    s.part(f"c{i}", "block", at(560, 30 + i * 80, size=(170, 58)), at(60 + i * 110, 270, size=(104, 58)), name=name)
s.wire("in", "views", "log")
for i in range(3):
    y, x = 30 + i * 80, 60 + i * 110
    s.wire(
        f"w{i}", "log", f"c{i}",
        points=[(314, 110 + (i - 1) * 10), (408, 110 + (i - 1) * 10), (408, y), (467, y)] if i != 1 else [(314, 110), (467, 110)],
        narrow={"points": [(280, 122), (280, 233)] if i == 2 else [(232 + i * 24, 122), (232 + i * 24, 152 + i * 26), (x, 152 + i * 26), (x, 233)]},
    )
still(
    "All views of Penguin race reach counter 1, and no other counter knows the video.",
    column(s.draw(now=["in", "w0"], filled={"c0": 1}, values={f"c{i}": video for i, (_, video) in enumerate(COUNTERS)})),
)
