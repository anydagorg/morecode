"""What is compared with the shop every night, and what is watched all day."""

from datetime import date

from visuals import column, records, still

assert date(2026, 11, 25).weekday() == 2
SHOP = {"Sun 22": 32_000, "Mon 23": 40_000, "Tue 24": 44_000}
HERE = SHOP | {"Mon 23": 40_001}
gaps = [HERE[day] - n for day, n in SHOP.items()]
assert gaps == [0, 1, 0]
GROWS, FREE, LIMIT = 2, 60, 10  # GB an hour, GB of disk
assert (LIMIT / GROWS, FREE / GROWS) == (5, 30)

still(
    "Wednesday, 02:00. One order of Monday is here and not in the shop: its delete never arrived.",
    column(
        records(["placed on", "shop", "here", "gap"], [[day, f"{n:,}", f"{HERE[day]:,}", f"+{HERE[day] - n}" if HERE[day] != n else "0"] for day, n in SHOP.items()], done=[0, 2], now=1),
        title="Each night: count both sides",
    ),
    column(
        records(["watched", "now", "alert at"], [["reader behind", "2 s", "2 min"], ["newest change", "4 min", "10 min"], ["log kept", "0.1 GB", f"{LIMIT} GB"]], done=[0, 1, 2]),
        title="All day: how far behind",
    ),
)
