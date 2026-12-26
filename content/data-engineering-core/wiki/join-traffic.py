"""Bytes that cross the network in the two joins, for a small second table and for a large one."""

from visuals import bars, column, still

CLICKS = 8_640_000 * 365 * 500  # a year of clicks, in bytes
PRODUCTS = 5_000 * 200  # `products`
MACHINES = 10
assert round(CLICKS / 1e12, 2) == 1.58


def broadcast(small):
    """A copy of the small table on each machine."""
    return MACHINES * small


def shuffle(big, small):
    """A row lands on its own machine once in ten times, so nine in ten cross the network."""
    return (big + small) * (MACHINES - 1) // MACHINES


small_copy, small_both = broadcast(PRODUCTS), shuffle(CLICKS, PRODUCTS)
big_copy, big_both = broadcast(CLICKS), shuffle(CLICKS, CLICKS)
assert small_copy == 10e6 and round(small_both / 1e12, 1) == 1.4
assert round(big_copy / 1e12) == 16 and round(big_both / 1e12, 1) == 2.8
assert small_both // small_copy == 141_912

still(
    "Bytes that cross the network, with 10 machines. A year of clicks is 1.6 TB, `products` 1 MB, and last year's clicks 1.6 TB more.",
    column(
        bars(
            ("products: copy it", small_copy / 1e9, "10 MB", "table", "done"),
            ("products: shuffle both", small_both / 1e9, "1.4 TB", "queue", "bad"),
            ("last year: copy it", big_copy / 1e9, "16 TB", "table", "bad"),
            ("last year: shuffle both", big_both / 1e9, "2.8 TB", "queue", "done"),
        ),
        note="By default Spark refuses to copy 8 GB or more, so the third bar is only the sum.",
    ),
)
