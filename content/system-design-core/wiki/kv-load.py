"""How much there is to keep, against what one machine keeps."""

from visuals import bars, column, still

KEYS, VALUE, COPIES, MACHINES = 5_000_000_000, 2_000, 3, 20
data = KEYS * VALUE / 10**12
kept = data * COPIES
one = kept / MACHINES
assert (data, kept, one) == (10, 30, 1.5)
assert KEYS * COPIES / MACHINES == 750_000_000
reads, writes, ANSWERS = 100_000, 20_000, 2  # a second, at the peak; a read asks two copies
assert (reads * ANSWERS + writes * COPIES) / MACHINES == 13_000

still(
    "5 billion keys of about 2 KB. With three copies of each, that fills 20 machines.",
    column(
        bars(
            ("One machine", one, "1.5 TB", "server"),
            ("All the data", data, "10 TB", "database"),
            ("With three copies", kept, "30 TB", "database", "now"),
        )
    ),
)
