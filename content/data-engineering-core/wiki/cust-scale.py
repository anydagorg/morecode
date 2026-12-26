"""The records of four systems, and how many people are behind them."""

from visuals import bars, column, still

RECORDS = {"Web shop accounts": (2_000_000, "browser"), "Newsletter addresses": (900_000, "file"), "Club cards of the shops": (800_000, "key"), "Help desk contacts": (300_000, "phone")}
total = sum(n for n, _ in RECORDS.values())
EXACT, SCORED = 1_000_000, 100_000  # records that join a customer who is there already
customers = total - EXACT - SCORED
assert (total, customers) == (4_000_000, 2_900_000)
assert total * 500 == 2_000_000_000  # bytes
assert round(total * (total - 1) / 2 / 1e12) == 8  # pairs, in million millions
assert 40_000_000 / total == 10  # compared for each record

still(
    "Assumed numbers. 4.0 million records are 2.9 million customers, as 1.1 million belong to one we have already.",
    column(bars(*((name, n, f"{n:,}", icon) for name, (n, icon) in RECORDS.items()), ("Different customers", customers, f"{customers:,}", "person", "now"))),
)
