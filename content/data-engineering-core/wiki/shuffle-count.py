"""The size of one shuffle partition, for three numbers of partitions, beside the memory of a task."""

from visuals import bars, column, still

BYTES, CORES = 1.6e12, 160
HEAP, MACHINE_CORES = 54, 16  # GB for the executor on a machine of 64 GB, and its cores
memory = (HEAP - 0.3) * 0.6 / MACHINE_CORES  # spark.memory.fraction is 0.6, after 300 MB set aside
assert round(memory) == 2 and HEAP * 1.1 < 64
size = {n: BYTES / n for n in (200, 8_000, 800_000)}
assert size == {200: 8e9, 8_000: 200e6, 800_000: 2e6}
assert 8_000 / CORES == 50 and 800_000 / CORES == 5_000

still(
    "A year of clicks goes through a shuffle to be sorted by customer: 1.6 TB. How large is one partition of it?",
    column(
        bars(
            ("200 partitions, the default", size[200] / 1e9, "8 GB", "file", "bad"),
            ("Memory for one task, assumed", 2, "2 GB", "server"),
            ("8,000 partitions", size[8_000] / 1e9, "200 MB", "file", "done"),
            ("800,000 partitions", size[800_000] / 1e9, "2 MB", "file", "bad"),
        )
    ),
)
