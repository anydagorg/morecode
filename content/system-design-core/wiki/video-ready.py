"""How long after the upload somebody can watch a film of 10 minutes."""

from visuals import bars, column, still

SEGMENTS, WORKERS = 100, 20
WORK = {"360p": 1, "720p": 3, "1080p": 8}  # seconds for one segment
one = SEGMENTS * sum(WORK.values())
assert one == 1200 and one / 60 == 20
assert one / WORKERS == 60
first = SEGMENTS * WORK["360p"] / WORKERS
assert first == 5

still(
    "From the end of the upload to the first view, for a film of 10 minutes.",
    column(
        bars(
            ("1 worker, all sizes", one, "20 minutes", "server"),
            ("20 workers, all sizes", one / WORKERS, "1 minute", "server"),
            ("20 workers, 360p first", first, "5 seconds", "server", "now"),
        )
    ),
)
