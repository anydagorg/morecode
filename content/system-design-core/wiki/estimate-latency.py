"""How long an SSD read, a datacenter trip, a disk seek and an ocean crossing take, to one scale."""

from visuals import bars, column, still

# In milliseconds, each at the slow end of its range.
MEMORY, SSD, DATACENTER, SEEK, OCEAN = 0.0001, 0.1, 1, 10, 150
assert round(SSD / MEMORY) == 1000 and SEEK == 10 * DATACENTER == 100 * SSD

still(
    "One trip across the ocean takes as long as 150 trips inside the datacenter.",
    column(
        bars(
            ("SSD, one random read", SSD, "0.1 ms", "table"),
            ("Datacenter, there and back", DATACENTER, "1 ms", "server"),
            ("Hard disk, one seek", SEEK, "10 ms", "database"),
            ("California to Netherlands and back", OCEAN, "150 ms", "cdn", "now"),
        ),
        note="Memory takes 100 ns, a thousandth of the SSD's time: too short to draw.",
    ),
)
