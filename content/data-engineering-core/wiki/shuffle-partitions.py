"""How a year of clicks is cut up: bytes, partitions, and rounds of tasks."""

from visuals import at, column, scene, still

BYTES, PARTITION, CORES = 1.6e12, 2**27, 160  # Spark's 128 MB are 134 million bytes
found = round(BYTES / PARTITION, -3)
assert found == 12_000 and found / CORES == 75 and BYTES / found <= PARTITION

s = scene(wide=(680, 112), narrow=(340, 330))
FIGURES = [("year", "browser", "1.6 TB", "of clicks", 36), ("parts", "file", "12,000", "partitions, or tasks", 254), ("rounds", "clock", "75", "tasks for each core", 500)]
for i, (id, icon, figure, what, x) in enumerate(FIGURES):
    s.part(id, icon, at(x, 74, 0.9, beside=True), at(60, 42 + i * 120, 0.9, beside=True), name=figure, note=what, big=True)
s.wire("cut", "year", "parts", label="÷ 128 MB", points=[(110, 34), (238, 34)], label_at=(142, 22), narrow={"points": [(60, 78), (60, 126)], "label_at": (76, 106)})
s.wire("share", "parts", "rounds", label="÷ 160 cores", points=[(330, 34), (484, 34)], label_at=(364, 22), narrow={"points": [(60, 198), (60, 246)], "label_at": (76, 226)})
still(
    "Spark cuts files into partitions of up to 128 MB by default: about 12,000 here. Each is one task.",
    column(s.draw(now=["cut", "share"])),
)
