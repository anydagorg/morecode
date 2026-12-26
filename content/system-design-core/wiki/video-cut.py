"""One film becomes 300 files: cut in one go, then 300 small jobs side by side."""

from visuals import at, go, scene, step

SEGMENTS, SIZES, WORKERS = 100, 3, 20
WORK = {"360p": 1, "720p": 3, "1080p": 8}  # seconds for one segment
jobs = SEGMENTS * SIZES
small = SEGMENTS * WORK["360p"] / WORKERS
every = SEGMENTS * sum(WORK.values()) / WORKERS
assert (jobs, small, every) == (300, 5, 60)

s = scene(wide=(690, 340), narrow=(340, 474))
s.part("film", "block", at(66, 150, size=(112, 60)), at(72, 44, size=(128, 60)), name="wheel.mov")
s.part("cutter", "server", at(206, 150, badge=(0, -52)), at(264, 44, badge=(0, 74)), name="Cutter")
s.part("queue", "queue", at(334, 150, value=(0, 66)), at(170, 170, value=(88, 0)), name="Jobs")
for i, name in enumerate(["Worker 1", "Worker 2", "Worker 20"]):
    s.part(f"w{i}", "server", at(476, 44 + i * 110, 0.8, value=(0, 62)), at(56 + i * 114, 298, 0.8, value=(0, 62)), name=name)
s.part("store", "block", at(622, 150, size=(116, 60)), at(170, 436, size=(200, 60)), name="Storage")
s.wire("read", "film", "cutter", narrow={})
s.wire("leave", "cutter", "queue", narrow={"points": [(230, 60), (170, 60), (170, 146)]})
for i in range(3):
    y, x = 44 + i * 110, 56 + i * 114
    s.wire(
        f"take{i}", "queue", f"w{i}", points=[(378, 150 + (i - 1) * 10), (412, 150 + (i - 1) * 10), (412, y), (447, y)] if i != 1 else [(378, 150), (447, 150)],
        narrow={"points": [(170, 228), (170, 264)] if i == 1 else [(170 + (i - 1) * 10, 228), (170 + (i - 1) * 10, 244), (x, 244), (x, 264)]},
    )
    s.wire(
        f"put{i}", f"w{i}", "store", points=[(505, y), (534, y), (534, 150 + (i - 1) * 10), (556, 150 + (i - 1) * 10)] if i != 1 else [(505, 150), (556, 150)],
        narrow={"points": [(x, 374), (x, 398)] if i == 1 else [(x, 374), (x, 386), (170 + (i - 1) * 60, 386), (170 + (i - 1) * 60, 398)]},
    )
takes, puts = [f"take{i}" for i in range(3)], [f"put{i}" for i in range(3)]


def busy(size, segments=("001", "002", "020"), mark=None):
    texts = [f"{segment} {size}" for segment in segments]
    return {f"w{i}": (text, mark) if mark else text for i, text in enumerate(texts)}


step(
    "A first worker cuts the film **every 6 seconds**: 100 segments. That is quick.",
    s.draw(now="read", filled={"film": 1}, values={"film": "10 minutes", "queue": "empty", "store": "empty"}, badges={"cutter": ("100 segments", "done")}, moves=[go("read", tag="1.2 GB")]),
)
step(
    "It leaves **300 jobs**, one for each segment in each size.",
    s.draw(now="leave", filled={"film": 1}, values={"film": "10 minutes", "queue": (f"{jobs} jobs", "now"), "store": "empty"}, moves=[go("leave", tag="300 jobs")]),
)
step(
    "20 workers take one each. **No job has to wait for another.**",
    s.draw(now=takes, filled={"film": 1}, values={"film": "10 minutes", "queue": f"{jobs - WORKERS} jobs", "store": "empty"} | busy("360p", mark="now"), moves=[go(wire) for wire in takes]),
)
left = jobs - SEGMENTS - WORKERS
assert left == 180
step(
    "After 5 seconds the whole film is there in 360p. Now the larger sizes.",
    s.draw(now=puts, filled={"film": 1, "store": 1}, values={"film": "10 minutes", "queue": f"{left} jobs", "store": ("100 of 300", "now")} | busy("720p"), moves=[go(wire) for wire in puts]),
)
step(
    "After a minute all is done. One machine alone would need **20 minutes**.",
    s.draw(filled={"film": 1, "store": 1}, values={"film": "10 minutes", "queue": "empty", "store": ("300 of 300", "done")}),
)
