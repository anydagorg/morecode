"""How many entries and balances a day brings, and how few accounts move."""

from visuals import bars, column, still

CURRENT, SAVINGS, LOANS, DAYS = 500_000, 240_000, 60_000, 2_000
accounts = CURRENT + SAVINGS + LOANS
ENTRIES, MOVED = 1_500_000, 300_000  # assumptions
assert accounts == 800_000 and ENTRIES / MOVED == 5
assert (ENTRIES * DAYS, accounts * DAYS) == (3_000_000_000, 1_600_000_000)
assert round(accounts * DAYS * 4 * 8 / 1e9) == 51  # GB, 4 columns
assert round(100 * MOVED / accounts) == 38

still(
    "One day at Lowmere Bank. All numbers are assumptions.",
    column(
        bars(
            ("Entries booked", ENTRIES, "1,500,000", "file"),
            ("Balances, one for each account", accounts, "800,000", "table", "now"),
            ("Accounts with an entry that day", MOVED, "300,000", "person"),
        )
    ),
)
