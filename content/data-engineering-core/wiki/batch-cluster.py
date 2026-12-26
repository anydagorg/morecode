"""A year of Quillby's clicks and the cluster that works on them: the numbers of Batch processing."""

from visuals import at, column, scene, still

A_DAY, CLICK, DAYS = 8_640_000, 500, 365  # clicks, assumed bytes for each, days
MACHINES, CORES, READS = 10, 16, 1e9  # and bytes a second that one machine reads, assumed
assert round(A_DAY * DAYS / 1e9, 1) == 3.2 and round(A_DAY * DAYS * CLICK / 1e12, 1) == 1.6
assert MACHINES * CORES == 160 and 1.6e12 / (MACHINES * READS) == 160

s = scene(wide=(680, 112), narrow=(340, 330))
FIGURES = [("year", "browser", "3.2 billion", "clicks a year, 1.6 TB", 36), ("cluster", "server", "10", "machines, 160 cores", 292), ("read", "clock", "160 s", "to read them once", 512)]
for i, (id, icon, figure, what, x) in enumerate(FIGURES):
    s.part(id, icon, at(x, 74, 0.9, beside=True), at(60, 42 + i * 120, 0.9, beside=True), name=figure, note=what, big=True)
s.wire("over", "year", "cluster", label="÷ 10 machines", points=[(120, 26), (276, 26)], label_at=(146, 14), narrow={"points": [(60, 78), (60, 126)], "label_at": (76, 106)})
s.wire("speed", "cluster", "read", label="÷ 1 GB/s", points=[(352, 26), (496, 26)], label_at=(392, 14), narrow={"points": [(60, 198), (60, 246)], "label_at": (76, 226)})
still(
    "Our cluster, all assumed: each machine has 16 cores, 64 GB of memory, and disks that read 1 GB a second.",
    column(s.draw(now=["over", "speed"])),
)
